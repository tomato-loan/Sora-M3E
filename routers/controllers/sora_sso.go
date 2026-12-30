package controllers

// 空盒 Sora: third-party sign-in (第三方登录) endpoints: OIDC / GitHub / QQ 互联.

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"net/url"
	"strings"
	"unicode/utf8"

	"github.com/cloudreve/Cloudreve/v4/application/dependency"
	"github.com/cloudreve/Cloudreve/v4/ent"
	"github.com/cloudreve/Cloudreve/v4/ent/user"
	"github.com/cloudreve/Cloudreve/v4/inventory"
	"github.com/cloudreve/Cloudreve/v4/pkg/serializer"
	"github.com/cloudreve/Cloudreve/v4/pkg/sora"
	"github.com/cloudreve/Cloudreve/v4/pkg/util"
	usersvc "github.com/cloudreve/Cloudreve/v4/service/user"
	"github.com/gin-gonic/gin"
	"github.com/gofrs/uuid"
)

const (
	soraSSOStatePrefix  = "sora_sso_state_"
	soraSSOTicketPrefix = "sora_sso_ticket_"
	soraSSOTTL          = 600
)

type soraSSOState struct {
	Provider string              `json:"provider"`
	Mode     string              `json:"mode"`
	UID      int                 `json:"uid,omitempty"`
	Redirect string              `json:"redirect,omitempty"`
	Req      sora.SSOAuthRequest `json:"req"`
}

type soraSSOProviderOut struct {
	ID   string `json:"id"`
	Name string `json:"name"`
	Icon string `json:"icon,omitempty"`
}

func soraSSORedirectURI(c *gin.Context, provider string) string {
	base := *dependency.FromContext(c).SettingProvider().SiteURL(c)
	base.Path = strings.TrimSuffix(base.Path, "/") + "/session/sso/" + provider
	base.RawQuery, base.Fragment = "", ""
	return base.String()
}

func soraSSOEnabledProviders(c *gin.Context) []soraSSOProviderOut {
	res := []soraSSOProviderOut{}
	for _, p := range sora.SSOProviders {
		cfg, err := sora.LoadSSOConfig(c, p)
		if err != nil || !cfg.Usable() {
			continue
		}
		res = append(res, soraSSOProviderOut{ID: p, Name: cfg.Name, Icon: cfg.Icon})
	}
	return res
}

func soraSSOLoggedIn(c *gin.Context) *ent.User {
	u := inventory.UserFromContext(c)
	if u == nil || inventory.IsAnonymousUser(u) {
		return nil
	}
	return u
}

func soraKVGetJSON(c *gin.Context, key string, v any) bool {
	kv := dependency.FromContext(c).KV()
	raw, ok := kv.Get(key)
	if !ok {
		return false
	}
	_ = kv.Delete(key) // one-time use
	s, _ := raw.(string)
	return s != "" && json.Unmarshal([]byte(s), v) == nil
}

func soraKVSetJSON(c *gin.Context, key string, v any) error {
	b, _ := json.Marshal(v)
	return dependency.FromContext(c).KV().Set(key, string(b), soraSSOTTL)
}

// SoraSSOProviders GET /session/sso/providers
func SoraSSOProviders(c *gin.Context) {
	c.JSON(200, serializer.Response{Data: gin.H{"providers": soraSSOEnabledProviders(c)}})
}

// SoraSSOStart POST /session/sso/:provider/start {mode: login|bind, redirect}
func SoraSSOStart(c *gin.Context) {
	var body struct {
		Mode     string `json:"mode"`
		Redirect string `json:"redirect"`
	}
	_ = c.ShouldBindJSON(&body)
	provider := c.Param("provider")
	cfg, err := sora.LoadSSOConfig(c, provider)
	if err != nil || !cfg.Usable() {
		soraFail(c, serializer.CodeFeatureNotEnabled, "This sign-in method is not enabled", err)
		return
	}
	st := soraSSOState{Provider: provider, Mode: "login"}
	if body.Mode == "bind" {
		u := soraSSOLoggedIn(c)
		if u == nil {
			soraFail(c, serializer.CodeCheckLogin, "Login required", nil)
			return
		}
		st.Mode, st.UID = "bind", u.ID
	}
	// Only same-site relative redirects.
	if strings.HasPrefix(body.Redirect, "/") && !strings.HasPrefix(body.Redirect, "//") {
		st.Redirect = body.Redirect
	}
	req := cfg.NewAuthRequest(soraSSORedirectURI(c, provider))
	authURL, err := cfg.AuthCodeURL(c, req)
	if err != nil {
		soraFail(c, serializer.CodeInternalSetting, "Failed to build sign-in URL", err)
		return
	}
	st.Req = *req
	if err := soraKVSetJSON(c, soraSSOStatePrefix+req.State, st); err != nil {
		soraFail(c, serializer.CodeInternalSetting, "Failed to save sign-in state", err)
		return
	}
	c.JSON(200, serializer.Response{Data: gin.H{"url": authURL}})
}

func soraSSOStatusErr(c *gin.Context, u *ent.User) bool {
	if u.Status == user.StatusManualBanned || u.Status == user.StatusSysBanned {
		soraFail(c, serializer.CodeUserBaned, "This account has been blocked", nil)
		return true
	}
	if u.Status == user.StatusInactive {
		soraFail(c, serializer.CodeUserNotActivated, "This account is not activated", nil)
		return true
	}
	return false
}

// soraSSOIssue signs the user in, or starts 2FA exactly like password login.
func soraSSOIssue(c *gin.Context, u *ent.User, provider, redirect string) {
	if soraSSOStatusErr(c, u) {
		return
	}
	if u.TwoFactorSecret != "" {
		sid := uuid.Must(uuid.NewV4()).String()
		_ = dependency.FromContext(c).KV().Set(fmt.Sprintf("user_2fa_%s", sid), u.ID, 600)
		c.JSON(200, serializer.Response{Code: serializer.CodeNotFullySuccess, Data: sid})
		return
	}
	util.WithValue(c, inventory.UserCtx{}, u)
	resp, err := usersvc.IssueToken(c)
	if err != nil {
		c.JSON(200, serializer.Err(c, err))
		return
	}
	sora.Record(c, sora.AuditUserLogin, u.ID, u.Email, map[string]any{"method": "sso:" + provider})
	c.JSON(200, serializer.Response{Data: gin.H{"status": "login", "login": resp, "redirect": redirect}})
}

func soraSSODoBind(c *gin.Context, uid int, id *sora.SSOIdentity) error {
	if b, err := sora.SSOFindBinding(c, id.Provider, id.Subject); err != nil {
		return serializer.NewError(serializer.CodeDBError, "Failed to query binding", err)
	} else if b != nil {
		if b.UserID == uid {
			return nil
		}
		return serializer.NewError(serializer.CodeConflict, "此第三方账号已绑定到其他用户", nil)
	}
	if err := sora.SSOBind(c, uid, id); err != nil {
		if errors.Is(err, sora.ErrSSOBindingExists) {
			return serializer.NewError(serializer.CodeConflict, "你已绑定过此类型的第三方账号，请先解绑", nil)
		}
		return serializer.NewError(serializer.CodeDBError, "Failed to save binding", err)
	}
	sora.Record(c, sora.AuditLinkAccount, uid, id.Provider, map[string]any{"provider": id.Provider, "name": id.Name})
	return nil
}

func soraSSOSyntheticEmail(id *sora.SSOIdentity) string {
	h := sha256.Sum256([]byte(id.Provider + ":" + id.Subject))
	return fmt.Sprintf("%s-%s@sso.sora.local", id.Provider, hex.EncodeToString(h[:])[:12])
}

func soraSSONick(id *sora.SSOIdentity) string {
	n := strings.TrimSpace(id.Name)
	if n == "" {
		n = strings.ToUpper(id.Provider[:1]) + id.Provider[1:] + " 用户"
	}
	for utf8.RuneCountInString(n) > 32 {
		_, size := utf8.DecodeLastRuneInString(n)
		n = n[:len(n)-size]
	}
	return n
}

// soraSSOSignup creates an account for an unknown identity. Returns (nil, nil)
// when the provider email belongs to an existing account (must bind instead).
func soraSSOSignup(c *gin.Context, id *sora.SSOIdentity) (*ent.User, error) {
	dep := dependency.FromContext(c)
	settings := dep.SettingProvider()
	email := ""
	if id.Email != "" && (id.Provider != sora.SSOOIDC || id.EmailVerified) {
		email = id.Email
	}
	if email != "" {
		// 空盒 Sora: batch A rule also applies to SSO-created accounts.
		if settings.DisableSubAddressEmail(c) {
			if at := strings.LastIndex(email, "@"); at > 0 && strings.Contains(email[:at], "+") {
				return nil, serializer.NewError(serializer.CodeParamErr, "不允许使用带“+”子地址的邮箱注册", nil)
			}
		}
		if _, err := dep.UserClient().GetByEmail(c, email); err == nil {
			return nil, nil
		}
	} else {
		email = soraSSOSyntheticEmail(id)
	}
	// Read settings BEFORE opening the transaction: on sqlite the pool has a single
	// connection, so a cache-miss setting read inside the tx would deadlock.
	args := &inventory.NewUserArgs{
		Email:   strings.ToLower(email),
		Nick:    soraSSONick(id),
		Status:  user.StatusActive,
		GroupID: settings.DefaultGroup(c),
	}
	uc, tx, _, err := inventory.WithTx(c, dep.UserClient())
	if err != nil {
		return nil, serializer.NewError(serializer.CodeDBError, "Failed to start transaction", err)
	}
	nu, err := uc.Create(c, args)
	if err != nil {
		_ = inventory.Rollback(tx)
		if errors.Is(err, inventory.ErrUserEmailExisted) || errors.Is(err, inventory.ErrInactiveUserExisted) {
			return nil, nil
		}
		return nil, serializer.NewError(serializer.CodeDBError, "Failed to create user", err)
	}
	if err := inventory.Commit(tx); err != nil {
		return nil, serializer.NewError(serializer.CodeDBError, "Failed to commit user", err)
	}
	if err := sora.SSOBind(c, nu.ID, id); err != nil {
		return nil, serializer.NewError(serializer.CodeDBError, "Failed to save binding", err)
	}
	sora.Record(c, sora.AuditUserSignup, nu.ID, nu.Email, map[string]any{"method": "sso:" + id.Provider})
	sora.GrantSignupPoints(c, nu.ID) // 空盒 Sora: 注册赠送积分
	usersvc.SoraNewUserDefaults(c, dep, nu) // 空盒 Sora batch F: 初始分享快捷方式
	// 空盒 Sora batch F: use the provider avatar as the site avatar.
	if id.Avatar != "" && sora.LoadMisc(c).SSOAvatar {
		if err := usersvc.SoraSetAvatarFromURL(c, dep, nu, id.Avatar); err != nil {
			dep.Logger().Warning("空盒 Sora: SSO avatar for user %d: %s", nu.ID, err)
		}
	}
	sora.Record(c, sora.AuditLinkAccount, nu.ID, id.Provider, map[string]any{"provider": id.Provider, "name": id.Name})
	return nu, nil
}

func soraSSOLoadUser(c *gin.Context, uid int) (*ent.User, error) {
	ctx := context.WithValue(c, inventory.LoadUserGroup{}, true)
	return dependency.FromContext(c).UserClient().GetByID(ctx, uid)
}

// SoraSSOCallback POST /session/sso/:provider/callback {code, state, error}
func SoraSSOCallback(c *gin.Context) {
	var body struct {
		Code             string `json:"code"`
		State            string `json:"state"`
		Error            string `json:"error"`
		ErrorDescription string `json:"error_description"`
	}
	_ = c.ShouldBindJSON(&body)
	provider := c.Param("provider")
	var st soraSSOState
	if body.State == "" || !soraKVGetJSON(c, soraSSOStatePrefix+body.State, &st) || st.Provider != provider || st.Req.State != body.State {
		soraFail(c, serializer.CodeParamErr, "登录请求已失效或状态校验失败，请重新发起登录", nil)
		return
	}
	if body.Error != "" {
		soraFail(c, serializer.CodeParamErr, "第三方平台返回错误："+body.Error+" "+body.ErrorDescription, nil)
		return
	}
	cfg, err := sora.LoadSSOConfig(c, provider)
	if err != nil || !cfg.Usable() {
		soraFail(c, serializer.CodeFeatureNotEnabled, "This sign-in method is not enabled", err)
		return
	}
	id, err := cfg.Exchange(c, body.Code, &st.Req)
	if err != nil {
		sora.Record(c, sora.AuditUserLoginFailed, 0, "", map[string]any{"method": "sso:" + provider, "error": err.Error()})
		soraFail(c, serializer.CodeCredentialInvalid, "第三方登录失败", err)
		return
	}

	if st.Mode == "bind" {
		cur := soraSSOLoggedIn(c)
		if cur == nil || cur.ID != st.UID {
			soraFail(c, serializer.CodeNoPermissionErr, "请使用发起绑定的账号完成绑定", nil)
			return
		}
		if err := soraSSODoBind(c, cur.ID, id); err != nil {
			c.JSON(200, serializer.Err(c, err))
			return
		}
		c.JSON(200, serializer.Response{Data: gin.H{"status": "bound", "provider": provider, "redirect": st.Redirect}})
		return
	}

	b, err := sora.SSOFindBinding(c, provider, id.Subject)
	if err != nil {
		soraFail(c, serializer.CodeDBError, "Failed to query binding", err)
		return
	}
	if b != nil {
		u, err := soraSSOLoadUser(c, b.UserID)
		if err == nil {
			soraSSOIssue(c, u, provider, st.Redirect)
			return
		}
		if !ent.IsNotFound(err) {
			soraFail(c, serializer.CodeDBError, "Failed to load user", err)
			return
		}
		sora.SSODeleteBindingByID(c, b.ID) // user was deleted
	}

	settings := dependency.FromContext(c).SettingProvider()
	canSignup := sora.SSOAutoSignup(c) && settings.RegisterEnabled(c)
	if canSignup {
		nu, err := soraSSOSignup(c, id)
		if err != nil {
			c.JSON(200, serializer.Err(c, err))
			return
		}
		if nu != nil {
			u, err := soraSSOLoadUser(c, nu.ID)
			if err != nil {
				soraFail(c, serializer.CodeDBError, "Failed to load user", err)
				return
			}
			soraSSOIssue(c, u, provider, st.Redirect)
			return
		}
	}

	ticket := sora.RandomToken(24)
	if err := soraKVSetJSON(c, soraSSOTicketPrefix+ticket, id); err != nil {
		soraFail(c, serializer.CodeInternalSetting, "Failed to save ticket", err)
		return
	}
	c.JSON(200, serializer.Response{Data: gin.H{
		"status":       "unbound",
		"ticket":       ticket,
		"provider":     provider,
		"name":         id.Name,
		"email_exists": canSignup,
		"redirect":     st.Redirect,
	}})
}

// SoraSSOBindTicket POST /sora/sso/ticket {ticket}: bind the identity of an
// unbound third-party sign-in to the account that just logged in.
func SoraSSOBindTicket(c *gin.Context) {
	var body struct {
		Ticket string `json:"ticket"`
	}
	_ = c.ShouldBindJSON(&body)
	u := inventory.UserFromContext(c)
	var id sora.SSOIdentity
	if body.Ticket == "" || !soraKVGetJSON(c, soraSSOTicketPrefix+body.Ticket, &id) || id.Subject == "" {
		soraFail(c, serializer.CodeParamErr, "绑定请求已过期，请重新使用第三方登录", nil)
		return
	}
	if err := soraSSODoBind(c, u.ID, &id); err != nil {
		c.JSON(200, serializer.Err(c, err))
		return
	}
	c.JSON(200, serializer.Response{Data: gin.H{"provider": id.Provider}})
}

// SoraSSOBindings GET /sora/sso/bindings
func SoraSSOBindings(c *gin.Context) {
	u := inventory.UserFromContext(c)
	list, err := sora.SSOUserBindings(c, u.ID)
	if err != nil {
		soraFail(c, serializer.CodeDBError, "Failed to list bindings", err)
		return
	}
	c.JSON(200, serializer.Response{Data: gin.H{
		"providers":    soraSSOEnabledProviders(c),
		"bindings":     list,
		"has_password": u.Password != "",
	}})
}

// SoraSSOUnbind DELETE /sora/sso/bindings/:provider
func SoraSSOUnbind(c *gin.Context) {
	u := inventory.UserFromContext(c)
	provider := c.Param("provider")
	list, err := sora.SSOUserBindings(c, u.ID)
	if err != nil {
		soraFail(c, serializer.CodeDBError, "Failed to list bindings", err)
		return
	}
	found, others := false, 0
	for _, b := range list {
		if b.Provider == provider {
			found = true
		} else {
			others++
		}
	}
	if !found {
		soraFail(c, serializer.CodeNotFound, "未绑定此第三方账号", nil)
		return
	}
	if u.Password == "" && others == 0 {
		soraFail(c, serializer.CodeParamErr, "这是你唯一的登录方式，请先设置密码或绑定其他第三方账号再解绑", nil)
		return
	}
	if _, err := sora.SSOUnbind(c, u.ID, provider); err != nil {
		soraFail(c, serializer.CodeDBError, "Failed to unbind", err)
		return
	}
	sora.Record(c, sora.AuditUnlinkAccount, u.ID, provider, map[string]any{"provider": provider})
	c.JSON(200, serializer.Response{})
}

// SoraSSOSetPassword POST /sora/sso/password {password}: first password for
// accounts created by third-party sign-in.
func SoraSSOSetPassword(c *gin.Context) {
	var body struct {
		Password string `json:"password"`
	}
	_ = c.ShouldBindJSON(&body)
	u := inventory.UserFromContext(c)
	if u.Password != "" {
		soraFail(c, serializer.CodeParamErr, "已设置过密码，请在“安全”中修改", nil)
		return
	}
	if l := len(body.Password); l < 6 || l > 128 {
		soraFail(c, serializer.CodeParamErr, "密码长度需为 6-128 个字符", nil)
		return
	}
	if _, err := dependency.FromContext(c).UserClient().UpdatePassword(c, u, body.Password); err != nil {
		soraFail(c, serializer.CodeDBError, "Failed to set password", err)
		return
	}
	sora.Record(c, sora.AuditChangePassword, u.ID, "", map[string]any{"method": "sso_first_password"})
	c.JSON(200, serializer.Response{})
}

// SoraAdminSSODiscover POST /admin/sora/sso/discover {url}
func SoraAdminSSODiscover(c *gin.Context) {
	var body struct {
		URL string `json:"url"`
	}
	_ = c.ShouldBindJSON(&body)
	if u, err := url.Parse(strings.TrimSpace(body.URL)); err != nil || (u.Scheme != "https" && u.Scheme != "http") || u.Host == "" {
		soraFail(c, serializer.CodeParamErr, "无效的发现文档 URL", err)
		return
	}
	d, err := sora.FetchOIDCDiscovery(c, body.URL, true)
	if err != nil {
		soraFail(c, serializer.CodeParamErr, "无法读取发现文档："+err.Error(), err)
		return
	}
	c.JSON(200, serializer.Response{Data: d})
}
