package controllers

// 空盒 Sora: audit log (事件) recording middleware + admin endpoints, and share abuse reports (举报).

import (
	"bytes"
	"encoding/json"
	"io"
	"net/url"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/cloudreve/Cloudreve/v4/application/constants"
	"github.com/cloudreve/Cloudreve/v4/application/dependency"
	"github.com/cloudreve/Cloudreve/v4/ent"
	entshare "github.com/cloudreve/Cloudreve/v4/ent/share"
	"github.com/cloudreve/Cloudreve/v4/ent/user"
	"github.com/cloudreve/Cloudreve/v4/inventory"
	"github.com/cloudreve/Cloudreve/v4/pkg/hashid"
	"github.com/cloudreve/Cloudreve/v4/pkg/serializer"
	"github.com/cloudreve/Cloudreve/v4/pkg/sora"
	"github.com/cloudreve/Cloudreve/v4/pkg/util"
	sharesvc "github.com/cloudreve/Cloudreve/v4/service/share"
	"github.com/gin-gonic/gin"
)

type soraBodyWriter struct {
	gin.ResponseWriter
	buf bytes.Buffer
}

func (w *soraBodyWriter) Write(b []byte) (int, error) {
	if w.buf.Len() < 1<<16 {
		w.buf.Write(b)
	}
	return w.ResponseWriter.Write(b)
}

func (w *soraBodyWriter) WriteString(s string) (int, error) {
	if w.buf.Len() < 1<<16 {
		w.buf.WriteString(s)
	}
	return w.ResponseWriter.WriteString(s)
}

type soraAuditCtx struct {
	c    *gin.Context
	body map[string]any
	code int
	data json.RawMessage
	uid  int
}

func (a *soraAuditCtx) str(k string) string {
	if v, ok := a.body[k].(string); ok {
		return v
	}
	return ""
}

func (a *soraAuditCtx) has(k string) bool {
	_, ok := a.body[k]
	return ok
}

func (a *soraAuditCtx) rec(t int, target string, content map[string]any) {
	sora.Record(a.c, t, a.uid, target, content)
}

func soraUserIDByEmail(c *gin.Context, email string) int {
	email = strings.ToLower(strings.TrimSpace(email))
	if email == "" {
		return 0
	}
	u, err := dependency.FromContext(c).DBClient().User.Query().Where(user.EmailEQ(email)).First(c)
	if err != nil {
		return 0
	}
	return u.ID
}

// soraShareTarget strips the password from a share link.
func soraShareTarget(link string) string {
	u, err := url.Parse(link)
	if err != nil {
		return link
	}
	parts := strings.Split(strings.Trim(u.Path, "/"), "/")
	if len(parts) >= 2 && parts[0] == "s" {
		u.Path = "/s/" + parts[1]
	}
	u.RawQuery = ""
	return u.String()
}

var soraAuditRules = map[string]func(a *soraAuditCtx){
	"POST /session/token": func(a *soraAuditCtx) {
		email := a.str("email")
		switch a.code {
		case 0:
			a.rec(sora.AuditUserLogin, email, map[string]any{"method": "password"})
		case serializer.CodeNotFullySuccess:
			// waiting for 2FA code
		default:
			a.uid = soraUserIDByEmail(a.c, email)
			a.rec(sora.AuditUserLoginFailed, email, map[string]any{"email": email, "code": a.code})
		}
	},
	"POST /session/token/2fa": func(a *soraAuditCtx) {
		if a.code == 0 {
			a.rec(sora.AuditUserLogin, "", map[string]any{"method": "password+2fa"})
		} else {
			a.rec(sora.AuditUserLoginFailed, "", map[string]any{"method": "2fa", "code": a.code})
		}
	},
	"POST /session/token/refresh": func(a *soraAuditCtx) {
		if a.code == 0 {
			a.rec(sora.AuditUserTokenRefresh, "", nil)
		}
	},
	"DELETE /session/token": func(a *soraAuditCtx) {
		if a.code == 0 {
			a.rec(sora.AuditUserLogout, "", nil)
		}
	},
	"POST /user": func(a *soraAuditCtx) {
		if a.code == 0 || a.code == serializer.CodeNotFullySuccess {
			email := a.str("email")
			a.uid = soraUserIDByEmail(a.c, email)
			a.rec(sora.AuditUserSignup, email, map[string]any{"email": email})
		}
	},
	"PATCH /user/setting": func(a *soraAuditCtx) {
		if a.code != 0 {
			return
		}
		if a.has("new_password") {
			a.rec(sora.AuditChangePassword, "", nil)
		}
		if v, ok := a.body["two_fa_enabled"].(bool); ok {
			if v {
				a.rec(sora.AuditEnable2FA, "", nil)
			} else {
				a.rec(sora.AuditDisable2FA, "", nil)
			}
		}
		if a.has("nick") {
			a.rec(sora.AuditChangeNick, "", map[string]any{"nick": a.str("nick")})
		}
	},
	"PUT /user/setting/avatar": func(a *soraAuditCtx) {
		if a.code == 0 {
			a.rec(sora.AuditChangeAvatar, "", nil)
		}
	},
	"POST /file/create": func(a *soraAuditCtx) {
		if a.code == 0 {
			a.rec(sora.AuditFileCreate, a.str("uri"), map[string]any{"type": a.str("type")})
		}
	},
	"POST /file/rename": func(a *soraAuditCtx) {
		if a.code == 0 {
			a.rec(sora.AuditFileRename, a.str("uri"), map[string]any{"new_name": a.str("new_name")})
		}
	},
	"POST /file/move": func(a *soraAuditCtx) {
		if a.code != 0 {
			return
		}
		t := sora.AuditMoveTo
		if v, _ := a.body["copy"].(bool); v {
			t = sora.AuditCopyTo
		}
		a.rec(t, a.str("dst"), map[string]any{"uris": a.body["uris"]})
	},
	"DELETE /file": func(a *soraAuditCtx) {
		if a.code != 0 {
			return
		}
		t := sora.AuditMoveToTrash
		if v, _ := a.body["skip_soft_delete"].(bool); v {
			t = sora.AuditDeleteFile
		}
		if uris, ok := a.body["uris"].([]any); ok {
			for _, u := range uris {
				if s, _ := u.(string); strings.Contains(s, "@trash") {
					t = sora.AuditDeleteFile
				}
			}
		}
		target := ""
		if uris, ok := a.body["uris"].([]any); ok && len(uris) > 0 {
			target, _ = uris[0].(string)
		}
		a.rec(t, target, map[string]any{"uris": a.body["uris"]})
	},
	"POST /file/restore": func(a *soraAuditCtx) {
		if a.code == 0 {
			target := ""
			if uris, ok := a.body["uris"].([]any); ok && len(uris) > 0 {
				target, _ = uris[0].(string)
			}
			a.rec(sora.AuditRestoreFile, target, map[string]any{"uris": a.body["uris"]})
		}
	},
	"PUT /share": func(a *soraAuditCtx) {
		if a.code == 0 {
			var link string
			_ = json.Unmarshal(a.data, &link)
			a.rec(sora.AuditShare, a.str("uri"), map[string]any{"link": soraShareTarget(link), "has_password": a.str("password") != ""})
		}
	},
	"POST /share/:id": func(a *soraAuditCtx) {
		if a.code == 0 {
			a.rec(sora.AuditEditShare, a.c.Param("id"), nil)
		}
	},
	"DELETE /share/:id": func(a *soraAuditCtx) {
		if a.code == 0 {
			a.rec(sora.AuditDeleteShare, a.c.Param("id"), nil)
		}
	},
	"DELETE /share": func(a *soraAuditCtx) {
		if a.code == 0 {
			a.rec(sora.AuditDeleteShare, "", map[string]any{"ids": a.body["ids"]})
		}
	},
	"GET /share/info/:id": func(a *soraAuditCtx) {
		if a.code == 0 {
			a.rec(sora.AuditShareLinkViewed, a.c.Param("id"), nil)
		}
	},
	"POST /share/report/:id": func(a *soraAuditCtx) {
		if a.code == 0 {
			a.rec(sora.AuditReportAbuse, a.c.Param("id"), map[string]any{"reason": a.body["reason"]})
		}
	},
	"PATCH /admin/settings": func(a *soraAuditCtx) {
		if a.code != 0 {
			return
		}
		keys := []string{}
		if m, ok := a.body["settings"].(map[string]any); ok {
			for k := range m {
				keys = append(keys, k)
			}
		}
		sora.ReloadConfig()
		a.rec(sora.AuditAdminSettingChange, strings.Join(keys, ","), map[string]any{"keys": keys})
	},
	"PUT /admin/user": func(a *soraAuditCtx) {
		if a.code == 0 {
			email := ""
			if u, ok := a.body["user"].(map[string]any); ok {
				email, _ = u["email"].(string)
			}
			a.rec(sora.AuditAdminUserChange, email, map[string]any{"action": "create", "email": email})
		}
	},
	"PUT /admin/user/:id": func(a *soraAuditCtx) {
		if a.code == 0 {
			c := map[string]any{"action": "update", "user_id": a.c.Param("id"), "password_changed": a.str("password") != ""}
			if u, ok := a.body["user"].(map[string]any); ok {
				c["email"] = u["email"]
				c["status"] = u["status"]
				c["group_id"] = u["group_users"]
			}
			a.rec(sora.AuditAdminUserChange, "user:"+a.c.Param("id"), c)
		}
	},
	"POST /admin/user/batch/delete": func(a *soraAuditCtx) {
		if a.code == 0 {
			a.rec(sora.AuditAdminUserChange, "", map[string]any{"action": "delete", "ids": a.body["ids"]})
		}
	},
	"PUT /admin/group": func(a *soraAuditCtx) {
		if a.code == 0 {
			name := ""
			if g, ok := a.body["group"].(map[string]any); ok {
				name, _ = g["name"].(string)
			}
			a.rec(sora.AuditAdminGroupChange, name, map[string]any{"action": "create", "name": name})
		}
	},
	"PUT /admin/group/:id": func(a *soraAuditCtx) {
		if a.code == 0 {
			name := ""
			if g, ok := a.body["group"].(map[string]any); ok {
				name, _ = g["name"].(string)
			}
			a.rec(sora.AuditAdminGroupChange, "group:"+a.c.Param("id"), map[string]any{"action": "update", "name": name})
		}
	},
	"DELETE /admin/group/:id": func(a *soraAuditCtx) {
		if a.code == 0 {
			a.rec(sora.AuditAdminGroupChange, "group:"+a.c.Param("id"), map[string]any{"action": "delete"})
		}
	},
	"POST /admin/share/batch/delete": func(a *soraAuditCtx) {
		if a.code == 0 {
			a.rec(sora.AuditAdminShareDelete, "", map[string]any{"ids": a.body["ids"]})
		}
	},
	"POST /admin/sora/abuse/:id/action": func(a *soraAuditCtx) {
		if a.code == 0 {
			a.rec(sora.AuditAdminAbuseHandle, "report:"+a.c.Param("id"), map[string]any{"action": a.str("action")})
		}
	},
}

// SoraAudit records audit events for the routes in soraAuditRules. It also
// stores the request IP / UA in the context for events recorded deeper down
// (e.g. upload completion).
func SoraAudit() gin.HandlerFunc {
	return func(c *gin.Context) {
		util.WithValue(c, sora.ReqMetaCtx{}, sora.ReqMeta{IP: c.ClientIP(), UA: c.Request.UserAgent(),
			Tickets: sora.ParseTickets(c.GetHeader("X-Cr-Purchase-Ticket"))})
		soraCaptureDep(c) // 空盒 Sora batch F: background mailers
		path := strings.TrimPrefix(c.FullPath(), constants.APIPrefix)
		rule, ok := soraAuditRules[c.Request.Method+" "+path]
		if !ok || !sora.AuditAny(c) {
			c.Next()
			return
		}

		var body map[string]any
		if c.Request.Body != nil && strings.Contains(c.ContentType(), "json") {
			raw, _ := io.ReadAll(io.LimitReader(c.Request.Body, 1<<20))
			c.Request.Body = io.NopCloser(io.MultiReader(bytes.NewReader(raw), c.Request.Body))
			_ = json.Unmarshal(raw, &body)
		}

		w := &soraBodyWriter{ResponseWriter: c.Writer}
		c.Writer = w
		c.Next()
		c.Writer = w.ResponseWriter

		var resp struct {
			Code int             `json:"code"`
			Data json.RawMessage `json:"data"`
		}
		if json.Unmarshal(w.buf.Bytes(), &resp) != nil {
			return
		}
		a := &soraAuditCtx{c: c, body: body, code: resp.Code, data: resp.Data, uid: inventory.UserIDFromContext(c)}
		if a.uid < 0 {
			a.uid = 0
		}
		func() {
			defer func() { _ = recover() }()
			rule(a)
		}()
	}
}

// ---------- admin: audit log ----------

type soraAuditOut struct {
	sora.AuditEntry
	User *soraUserBrief `json:"user,omitempty"`
}

func soraParseTime(v string) int64 {
	v = strings.TrimSpace(v)
	if v == "" {
		return 0
	}
	if n, err := strconv.ParseInt(v, 10, 64); err == nil {
		return n
	}
	if t, err := time.Parse(time.RFC3339, v); err == nil {
		return t.Unix()
	}
	return 0
}

func soraParseTypes(v string) []int {
	res := []int{}
	for _, p := range strings.Split(v, ",") {
		if n, err := strconv.Atoi(strings.TrimSpace(p)); err == nil {
			res = append(res, n)
		}
	}
	return res
}

// SoraAdminListAudit GET /admin/sora/audit?page=&page_size=&types=&user_id=&ip=&from=&to=&target=
func SoraAdminListAudit(c *gin.Context) {
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "20"))
	uid, _ := strconv.Atoi(c.Query("user_id"))
	f := sora.AuditFilter{
		Types:  soraParseTypes(c.Query("types")),
		UserID: uid,
		IP:     strings.TrimSpace(c.Query("ip")),
		From:   soraParseTime(c.Query("from")),
		To:     soraParseTime(c.Query("to")),
		Target: strings.TrimSpace(c.Query("target")),
	}
	logs, total, err := sora.ListAudit(c, f, page, pageSize)
	if err != nil {
		soraFail(c, serializer.CodeDBError, "Failed to list audit logs", err)
		return
	}
	ids := []int{}
	for _, l := range logs {
		if l.UserID > 0 {
			ids = append(ids, l.UserID)
		}
	}
	users := soraBriefUsers(c, ids)
	out := make([]soraAuditOut, 0, len(logs))
	for _, l := range logs {
		o := soraAuditOut{AuditEntry: l}
		if u, ok := users[l.UserID]; ok {
			o.User = &u
		}
		out = append(out, o)
	}
	c.JSON(200, serializer.Response{Data: gin.H{"logs": out, "total": total, "supported_types": sora.SupportedAuditTypes}})
}

type soraAuditCleanupReq struct {
	Before string `json:"before"`
	Types  []int  `json:"types"`
}

// SoraAdminCleanupAudit POST /admin/sora/audit/cleanup
func SoraAdminCleanupAudit(c *gin.Context) {
	var req soraAuditCleanupReq
	if err := c.ShouldBindJSON(&req); err != nil {
		soraFail(c, serializer.CodeParamErr, "Invalid request", err)
		return
	}
	before := soraParseTime(req.Before)
	if before <= 0 {
		soraFail(c, serializer.CodeParamErr, "before is required", nil)
		return
	}
	n, err := sora.CleanupAudit(c, before, req.Types)
	if err != nil {
		soraFail(c, serializer.CodeDBError, "Failed to clean up audit logs", err)
		return
	}
	c.JSON(200, serializer.Response{Data: n})
}

// ---------- abuse reports ----------

type soraReportReq struct {
	Reason      int    `json:"reason"`
	Description string `json:"description"`
}

// SoraReportShare POST /share/report/:id (anonymous allowed, rate limited)
func SoraReportShare(c *gin.Context) {
	if !sora.AbuseReportEnabled(c) {
		soraFail(c, serializer.CodeFeatureNotEnabled, "Abuse report is not enabled", nil)
		return
	}
	var req soraReportReq
	if err := c.ShouldBindJSON(&req); err != nil {
		soraFail(c, serializer.CodeParamErr, "Invalid request", err)
		return
	}
	req.Description = strings.TrimSpace(req.Description)
	if req.Reason < 0 || req.Reason > 3 || utf8.RuneCountInString(req.Description) > 1000 {
		soraFail(c, serializer.CodeParamErr, "Invalid reason or description too long", nil)
		return
	}
	shareID := hashid.FromContext(c)
	s, err := soraGetShare(c, shareID)
	if err != nil || s == nil {
		soraFail(c, serializer.CodeNotFound, "Share not found", err)
		return
	}
	uid := inventory.UserIDFromContext(c)
	if uid < 0 {
		uid = 0
	}
	ip := c.ClientIP()
	key := ip
	if uid > 0 {
		key = "u" + strconv.Itoa(uid)
	}
	if !sora.Allow("abuse:"+key+":"+strconv.Itoa(shareID), 1, 10*time.Minute) ||
		!sora.Allow("abuse:"+key, 5, time.Hour) || !sora.Allow("abuse-ip:"+ip, 20, 24*time.Hour) {
		soraFail(c, serializer.CodeParamErr, "Too many reports, please try again later", nil)
		return
	}
	owner := 0
	if s.Edges.User != nil {
		owner = s.Edges.User.ID
	}
	if err := sora.CreateReport(c, &sora.AbuseReport{ShareID: shareID, ShareOwnerID: owner, ReporterID: uid, ReporterIP: ip,
		Reason: req.Reason, Description: req.Description}); err != nil {
		soraFail(c, serializer.CodeDBError, "Failed to save report", err)
		return
	}
	c.JSON(200, serializer.Response{})
}

func soraGetShare(c *gin.Context, id int) (*ent.Share, error) {
	return dependency.FromContext(c).DBClient().Share.Query().
		Where(entshare.ID(id)).
		WithUser().WithFile().First(c)
}

type soraReportShare struct {
	ID          int            `json:"id"`
	HashID      string         `json:"hash_id"`
	URL         string         `json:"url"`
	FileName    string         `json:"file_name"`
	IsFolder    bool           `json:"is_folder"`
	Views       int            `json:"views"`
	Owner       *soraUserBrief `json:"owner,omitempty"`
	OwnerStatus string         `json:"owner_status,omitempty"`
}

type soraReportOut struct {
	sora.AbuseReport
	Share    *soraReportShare `json:"share,omitempty"`
	Reporter *soraUserBrief   `json:"reporter,omitempty"`
	Handler  *soraUserBrief   `json:"handler,omitempty"`
}

// SoraAdminListAbuse GET /admin/sora/abuse?status=&page=&page_size=
func SoraAdminListAbuse(c *gin.Context) {
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "20"))
	status, err := strconv.Atoi(c.DefaultQuery("status", "-1"))
	if err != nil {
		status = -1
	}
	reports, total, pending, err := sora.ListReports(c, status, page, pageSize)
	if err != nil {
		soraFail(c, serializer.CodeDBError, "Failed to list reports", err)
		return
	}
	dep := dependency.FromContext(c)
	ids := []int{}
	shareIDs := []int{}
	for _, r := range reports {
		ids = append(ids, r.ReporterID, r.ShareOwnerID, r.HandledBy)
		shareIDs = append(shareIDs, r.ShareID)
	}
	users := soraBriefUsers(c, ids)
	statuses := map[int]string{}
	if len(ids) > 0 {
		if us, err := dep.DBClient().User.Query().Where(user.IDIn(ids...)).All(c); err == nil {
			for _, u := range us {
				statuses[u.ID] = string(u.Status)
			}
		}
	}
	shares := map[int]*ent.Share{}
	if len(shareIDs) > 0 {
		if ss, err := dep.DBClient().Share.Query().Where(entshare.IDIn(shareIDs...)).WithFile().WithUser().All(c); err == nil {
			for _, s := range ss {
				shares[s.ID] = s
			}
		}
	}
	base := dep.SettingProvider().SiteURL(c)
	out := make([]soraReportOut, 0, len(reports))
	for _, r := range reports {
		o := soraReportOut{AbuseReport: r}
		if u, ok := users[r.ReporterID]; ok {
			o.Reporter = &u
		}
		if u, ok := users[r.HandledBy]; ok {
			o.Handler = &u
		}
		if s, ok := shares[r.ShareID]; ok {
			hid := hashid.EncodeShareID(dep.HashIDEncoder(), s.ID)
			rs := &soraReportShare{ID: s.ID, HashID: hid, Views: s.Views}
			rs.URL = base.ResolveReference(&url.URL{Path: "/s/" + hid}).String()
			if s.Password != "" {
				rs.URL += "/" + s.Password
			}
			if s.Edges.File != nil {
				rs.FileName = s.Edges.File.Name
				rs.IsFolder = int(s.Edges.File.Type) == 1
			}
			if u, ok := users[r.ShareOwnerID]; ok {
				rs.Owner = &u
				rs.OwnerStatus = statuses[r.ShareOwnerID]
			}
			o.Share = rs
		}
		out = append(out, o)
	}
	c.JSON(200, serializer.Response{Data: gin.H{"reports": out, "total": total, "pending": pending}})
}

type soraAbuseActionReq struct {
	Action string `json:"action"` // handled | dismiss | pending | delete_share | ban_user
	Note   string `json:"note"`
}

// SoraAdminAbuseAction POST /admin/sora/abuse/:id/action
func SoraAdminAbuseAction(c *gin.Context) {
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		soraFail(c, serializer.CodeParamErr, "Invalid id", err)
		return
	}
	var req soraAbuseActionReq
	if err := c.ShouldBindJSON(&req); err != nil {
		soraFail(c, serializer.CodeParamErr, "Invalid request", err)
		return
	}
	r, err := sora.GetReport(c, id)
	if err != nil {
		soraFail(c, serializer.CodeNotFound, "Report not found", err)
		return
	}
	admin := inventory.UserIDFromContext(c)
	dep := dependency.FromContext(c)
	switch req.Action {
	case "handled":
		err = sora.SetReportStatus(c, id, sora.AbuseStatusHandled, admin, req.Note, false)
	case "dismiss":
		err = sora.SetReportStatus(c, id, sora.AbuseStatusDismissed, admin, req.Note, false)
	case "pending":
		err = sora.SetReportStatus(c, id, sora.AbuseStatusPending, 0, "", false)
	case "delete_share":
		if s, _ := soraGetShare(c, r.ShareID); s != nil {
			if err = sharesvc.DeleteShare(c, r.ShareID); err != nil {
				soraFail(c, serializer.CodeNotSet, "Failed to delete share", err)
				return
			}
		}
		err = sora.SetReportStatus(c, id, sora.AbuseStatusHandled, admin, "share deleted", true)
	case "ban_user":
		if r.ShareOwnerID <= 0 {
			soraFail(c, serializer.CodeNotFound, "Share owner unknown", nil)
			return
		}
		target, e := dep.DBClient().User.Query().Where(user.ID(r.ShareOwnerID)).WithGroup().First(c)
		if e != nil {
			soraFail(c, serializer.CodeNotFound, "User not found", e)
			return
		}
		if target.ID == admin || target.Edges.Group != nil && target.Edges.Group.ID == 1 {
			soraFail(c, serializer.CodeNoPermissionErr, "Refusing to ban an administrator", nil)
			return
		}
		if e := dep.DBClient().User.UpdateOneID(target.ID).SetStatus(user.StatusManualBanned).Exec(c); e != nil {
			soraFail(c, serializer.CodeDBError, "Failed to ban user", e)
			return
		}
		err = sora.SetReportStatus(c, id, sora.AbuseStatusHandled, admin, "sharer banned", true)
	default:
		soraFail(c, serializer.CodeParamErr, "Unknown action", nil)
		return
	}
	if err != nil {
		soraFail(c, serializer.CodeDBError, "Failed to update report", err)
		return
	}
	c.JSON(200, serializer.Response{})
}

type soraAbuseDeleteReq struct {
	IDs []int64 `json:"ids"`
}

// SoraAdminDeleteAbuse POST /admin/sora/abuse/batch/delete
func SoraAdminDeleteAbuse(c *gin.Context) {
	var req soraAbuseDeleteReq
	if err := c.ShouldBindJSON(&req); err != nil || len(req.IDs) == 0 {
		soraFail(c, serializer.CodeParamErr, "Invalid request", err)
		return
	}
	if err := sora.DeleteReports(c, req.IDs); err != nil {
		soraFail(c, serializer.CodeDBError, "Failed to delete reports", err)
		return
	}
	c.JSON(200, serializer.Response{})
}
