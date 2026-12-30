package controllers

// 空盒 Sora batch F: paid shares (付费分享 / 匿名购买), SSO avatar, admin view of
// a user's third-party bindings, and the over-quota reminder mailer.

import (
	"context"
	"fmt"
	"strings"
	"sync"
	"time"

	"github.com/cloudreve/Cloudreve/v4/application/dependency"
	"github.com/cloudreve/Cloudreve/v4/ent/user"
	"github.com/cloudreve/Cloudreve/v4/inventory"
	"github.com/cloudreve/Cloudreve/v4/pkg/email"
	"github.com/cloudreve/Cloudreve/v4/pkg/filemanager/fs/dbfs"
	"github.com/cloudreve/Cloudreve/v4/pkg/hashid"
	"github.com/cloudreve/Cloudreve/v4/pkg/serializer"
	"github.com/cloudreve/Cloudreve/v4/pkg/sora"
	usersvc "github.com/cloudreve/Cloudreve/v4/service/user"
	"github.com/gin-gonic/gin"
)

var soraDepOnce sync.Once

// soraCaptureDep wires background mailers to the app dependency on the first request.
func soraCaptureDep(c *gin.Context) {
	soraDepOnce.Do(func() {
		dep := dependency.FromContext(c)
		if dep == nil {
			return
		}
		sora.OveruseNotifier = func(ctx context.Context, uid int, used, capacity int64, deadline time.Time) {
			go soraSendOveruse(dep, uid, used, capacity, deadline)
		}
	})
}

func soraSendOveruse(dep dependency.Dep, uid int, used, capacity int64, deadline time.Time) {
	bg := context.Background()
	u, err := dep.DBClient().User.Query().Where(user.ID(uid)).Only(bg)
	if err != nil || u.Email == "" || strings.HasSuffix(u.Email, "@sso.sora.local") {
		return
	}
	settings := dep.SettingProvider()
	url := strings.TrimSuffix(settings.SiteURL(bg).String(), "/") + "/home"
	title, body, err := email.NewOveruseEmail(bg, settings, u, url, soraBytes(used), soraBytes(capacity),
		deadline.In(time.FixedZone("CST", 8*3600)).Format("2006-01-02 15:04"))
	if err != nil {
		dep.Logger().Warning("空盒 Sora: failed to render overuse email: %s", err)
		return
	}
	if err := dep.EmailClient(bg).Send(bg, u.Email, title, body); err != nil {
		dep.Logger().Warning("空盒 Sora: failed to send overuse email to user %d: %s", uid, err)
		return
	}
	sora.Record(bg, sora.AuditUserExceedQuotaNotified, uid, "", map[string]any{"used": used, "capacity": capacity, "deadline": deadline.Unix()})
}

type soraSharePurchaseReq struct {
	Method     string `json:"method" binding:"required"`
	Password   string `json:"password"`
	ReturnPath string `json:"return_path"`
}

// soraSafeReturnPath accepts only same-site share / file manager paths.
func soraSafeReturnPath(p string) string {
	if !(strings.HasPrefix(p, "/s/") || strings.HasPrefix(p, "/home?")) || strings.ContainsAny(p, "\r\n\\#") ||
		strings.Contains(p, "//") || len(p) > 600 {
		return ""
	}
	return p
}

// SoraSharePurchase POST /sora/share/:id/purchase {method, password, return_path}
// starts an EPay payment for a paid share (cash only since batch G; also for
// anonymous visitors when 匿名购买 is enabled; they get a ticket).
func SoraSharePurchase(c *gin.Context) {
	cfg, ok := soraVasRequireEnabled(c)
	if !ok {
		return
	}
	misc := sora.LoadMisc(c)
	var req soraSharePurchaseReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(200, ErrorResponse(err))
		return
	}
	dep := dependency.FromContext(c)
	sid, err := dep.HashIDEncoder().Decode(c.Param("id"), hashid.ShareID)
	if err != nil {
		soraFail(c, serializer.CodeNotFound, "分享不存在", nil)
		return
	}
	ctx := context.WithValue(context.WithValue(c, inventory.LoadShareFile{}, true), inventory.LoadShareUser{}, true)
	share, err := dep.ShareClient().GetByID(ctx, sid)
	if err != nil || inventory.IsValidShare(share) != nil || share.Edges.File == nil || share.Edges.User == nil {
		soraFail(c, serializer.CodeNotFound, "分享不存在或已失效", nil)
		return
	}
	if share.Password != "" && share.Password != req.Password {
		soraFail(c, serializer.CodeIncorrectPassword, "分享密码错误", nil)
		return
	}
	price := sora.SharePrice(sid)
	if price <= 0 {
		soraFail(c, serializer.CodeParamErr, "此分享无需购买", nil)
		return
	}
	u := inventory.UserFromContext(c)
	anon := inventory.IsAnonymousUser(u)
	buyer := 0
	if !anon {
		buyer = u.ID
	}
	if !anon && u.ID == share.Edges.User.ID {
		soraFail(c, serializer.CodeParamErr, "不能购买自己的分享", nil)
		return
	}
	if _, ok := sora.ShareGate(c, sid, buyer, dbfs.SoraSharePrivileged(u, share.Edges.User.ID)); ok {
		c.JSON(200, serializer.Response{Data: gin.H{"purchased": true}})
		return
	}
	if req.Method == sora.MethodPoints {
		soraFail(c, serializer.CodeParamErr, "付费分享只能在线付款", nil)
		return
	}
	if anon {
		if !misc.ShareAnonBuy {
			soraFail(c, serializer.CodeAnonymouseAccessDenied, "请登录后购买此分享", nil)
			return
		}
		if !sora.Allow("share-buy-ip-"+c.ClientIP(), 20, time.Hour) {
			soraFail(c, serializer.CodeParamErr, "操作过于频繁，请稍后再试", nil)
			return
		}
	} else if !sora.Allow(fmt.Sprintf("share-buy-u-%d", u.ID), 60, time.Hour) {
		soraFail(c, serializer.CodeParamErr, "操作过于频繁，请稍后再试", nil)
		return
	}
	if !sora.IsEPayMethod(req.Method) || !cfg.EPay.Usable() || !cfg.EPay.HasMethod(req.Method) {
		soraFail(c, serializer.CodeParamErr, "不支持的支付方式", nil)
		return
	}
	o, ticket, err := sora.NewShareOrder(cfg, misc, sora.ShareOrderArgs{ShareID: sid, ShareHash: c.Param("id"), OwnerID: share.Edges.User.ID,
		Name: share.Edges.File.Name, Price: price, BuyerID: buyer, Method: req.Method})
	if err != nil {
		soraFail(c, serializer.CodeParamErr, err.Error(), nil)
		return
	}
	if err := sora.CreatePendingOrder(c, o); err != nil {
		soraFail(c, serializer.CodeDBError, "Failed to create order", err)
		return
	}
	notify, ret, site := soraVasURLs(c, o.TradeNo)
	if p := soraSafeReturnPath(req.ReturnPath); p != "" {
		base := strings.TrimSuffix(dep.SettingProvider().SiteURL(c).String(), "/")
		sep := "?"
		if strings.Contains(p, "?") {
			sep = "&"
		}
		ret = base + p + sep + "sora_order=" + o.TradeNo
	}
	out := gin.H{"order": soraOrderOut(o), "ticket": ticket}
	if cfg.EPay.Mode == "mapi" {
		device := "pc"
		if ua := strings.ToLower(c.Request.UserAgent()); strings.Contains(ua, "mobile") || strings.Contains(ua, "android") || strings.Contains(ua, "iphone") {
			device = "mobile"
		}
		payURL, qr, err := sora.EPayMapi(c, cfg, o, notify, ret, site, c.ClientIP(), device)
		if err != nil {
			_, _ = sora.CancelOrder(context.WithoutCancel(c), o.ID)
			soraFail(c, serializer.CodeInternalSetting, "支付网关下单失败："+err.Error(), nil)
			return
		}
		out["pay_url"], out["qrcode"] = payURL, qr
	} else {
		out["pay_url"] = sora.EPaySubmitURL(cfg, o, notify, ret, site)
	}
	c.JSON(200, serializer.Response{Data: out})
}

// SoraShareOrder GET /sora/share/order/:trade_no?ticket= — status of a paid-share
// order (anonymous orders are identified by their ticket).
func SoraShareOrder(c *gin.Context) {
	o, err := sora.GetOrder(c, c.Param("trade_no"))
	if err != nil || o.Kind != sora.KindShare {
		soraFail(c, serializer.CodeNotFound, "订单不存在", nil)
		return
	}
	if o.UserID == 0 {
		if t := c.Query("ticket"); t == "" || t != o.OrderTicket() {
			soraFail(c, serializer.CodeNotFound, "订单不存在", nil)
			return
		}
	} else if u := inventory.UserFromContext(c); inventory.IsAnonymousUser(u) || u.ID != o.UserID {
		soraFail(c, serializer.CodeNotFound, "订单不存在", nil)
		return
	}
	o = soraActiveQuery(c, sora.LoadVasConfig(c), o)
	c.JSON(200, serializer.Response{Data: gin.H{"trade_no": o.TradeNo, "status": o.Status, "name": o.Name, "amount": o.Amount,
		"currency": o.Currency}})
}

// SoraSSOUseAvatar POST /sora/sso/avatar/:provider — use the third-party avatar as site avatar.
func SoraSSOUseAvatar(c *gin.Context) {
	u := inventory.UserFromContext(c)
	list, err := sora.SSOUserBindings(c, u.ID)
	if err != nil {
		soraFail(c, serializer.CodeDBError, "Failed to list bindings", err)
		return
	}
	for _, b := range list {
		if b.Provider == c.Param("provider") && b.Avatar != "" {
			if err := usersvc.SoraSetAvatarFromURL(c, dependency.FromContext(c), u, b.Avatar); err != nil {
				soraFail(c, serializer.CodeParamErr, "无法获取第三方头像："+err.Error(), nil)
				return
			}
			sora.Record(c, sora.AuditChangeAvatar, u.ID, "", map[string]any{"source": "sso:" + b.Provider})
			c.JSON(200, serializer.Response{})
			return
		}
	}
	soraFail(c, serializer.CodeNotFound, "此第三方账号没有头像", nil)
}

// SoraAdminUserSSO GET /admin/sora/user/:id/sso
func SoraAdminUserSSO(c *gin.Context) {
	u, ok := soraAdminUID(c)
	if !ok {
		return
	}
	list, err := sora.SSOUserBindings(c, u.ID)
	if err != nil {
		soraFail(c, serializer.CodeDBError, "Failed to list bindings", err)
		return
	}
	since, banned := sora.OverQuotaSince(c, u.ID)
	c.JSON(200, serializer.Response{Data: gin.H{"bindings": list, "has_password": u.Password != "", "over_quota_since": since,
		"frozen_at": banned}})
}

// SoraAdminUserSSOUnbind DELETE /admin/sora/user/:id/sso/:provider
func SoraAdminUserSSOUnbind(c *gin.Context) {
	u, ok := soraAdminUID(c)
	if !ok {
		return
	}
	n, err := sora.SSOUnbind(c, u.ID, c.Param("provider"))
	if err != nil {
		soraFail(c, serializer.CodeDBError, "Failed to unbind", err)
		return
	}
	if n == 0 {
		soraFail(c, serializer.CodeNotFound, "未绑定此第三方账号", nil)
		return
	}
	sora.Record(c, sora.AuditUnlinkAccount, u.ID, c.Param("provider"), map[string]any{"provider": c.Param("provider"), "by_admin": inventory.UserFromContext(c).ID})
	c.JSON(200, serializer.Response{})
}

func soraBytes(b int64) string {
	units := []string{"B", "KB", "MB", "GB", "TB", "PB"}
	f := float64(b)
	i := 0
	for f >= 1024 && i < len(units)-1 {
		f /= 1024
		i++
	}
	if i == 0 {
		return fmt.Sprintf("%d B", b)
	}
	return fmt.Sprintf("%.2f %s", f, units[i])
}
