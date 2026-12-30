package controllers

// 空盒 Sora: daily check-in and in-site mail endpoints.

import (
	"errors"
	"strconv"
	"strings"
	"unicode/utf8"

	"github.com/cloudreve/Cloudreve/v4/application/dependency"
	"github.com/cloudreve/Cloudreve/v4/ent"
	"github.com/cloudreve/Cloudreve/v4/ent/user"
	"github.com/cloudreve/Cloudreve/v4/inventory"
	"github.com/cloudreve/Cloudreve/v4/pkg/serializer"
	"github.com/cloudreve/Cloudreve/v4/pkg/sora"
	"github.com/gin-gonic/gin"
)

const (
	soraMaxSubject = 120
	soraMaxBody    = 10000
)

type soraCheckinConfig struct {
	Enabled bool
	MinMB   int64
	MaxMB   int64
}

func soraLoadCheckinConfig(c *gin.Context) soraCheckinConfig {
	cfg := soraCheckinConfig{Enabled: true, MinMB: 10, MaxMB: 100}
	vals, err := dependency.FromContext(c).SettingClient().Gets(c, []string{
		sora.SettingCheckinEnabled, sora.SettingCheckinMinMB, sora.SettingCheckinMaxMB,
	})
	if err != nil {
		return cfg
	}
	if v, ok := vals[sora.SettingCheckinEnabled]; ok {
		cfg.Enabled = v == "1" || strings.EqualFold(v, "true")
	}
	if v, err := strconv.ParseInt(strings.TrimSpace(vals[sora.SettingCheckinMinMB]), 10, 64); err == nil {
		cfg.MinMB = v
	}
	if v, err := strconv.ParseInt(strings.TrimSpace(vals[sora.SettingCheckinMaxMB]), 10, 64); err == nil {
		cfg.MaxMB = v
	}
	if cfg.MinMB < 0 {
		cfg.MinMB = 0
	}
	if cfg.MaxMB < cfg.MinMB {
		cfg.MaxMB = cfg.MinMB
	}
	return cfg
}

func soraFail(c *gin.Context, code int, msg string, err error) {
	c.JSON(200, serializer.ErrWithDetails(c, code, msg, err))
}

// SoraCheckinStatus GET /sora/checkin
func SoraCheckinStatus(c *gin.Context) {
	u := inventory.UserFromContext(c)
	cfg := soraLoadCheckinConfig(c)
	st, err := sora.Status(c, u.ID)
	if err != nil {
		soraFail(c, serializer.CodeDBError, "Failed to load check-in status", err)
		return
	}
	st.Enabled = cfg.Enabled
	st.MinMB = cfg.MinMB
	st.MaxMB = cfg.MaxMB
	c.JSON(200, serializer.Response{Data: st})
}

// SoraCheckin POST /sora/checkin
func SoraCheckin(c *gin.Context) {
	u := inventory.UserFromContext(c)
	cfg := soraLoadCheckinConfig(c)
	if !cfg.Enabled {
		soraFail(c, serializer.CodeFeatureNotEnabled, "Check-in is disabled", nil)
		return
	}
	bonus := sora.RandomBonus(cfg.MinMB, cfg.MaxMB)
	vas := sora.LoadVasConfig(c) // 空盒 Sora: 签到积分 / 可关闭签到容量
	if vas.Enabled && !vas.CheckinStorage {
		bonus = 0
	}
	if err := sora.Checkin(c, u.ID, bonus); err != nil {
		if errors.Is(err, sora.ErrAlreadyCheckedIn) {
			soraFail(c, serializer.CodeConflict, "Already checked in today", nil)
			return
		}
		soraFail(c, serializer.CodeDBError, "Failed to check in", err)
		return
	}
	var points int64
	if vas.Enabled && vas.CheckinPoints > 0 {
		if _, err := sora.AddPoints(c, u.ID, vas.CheckinPoints, "checkin", sora.Today(), false); err == nil {
			points = vas.CheckinPoints
		}
	}
	st, err := sora.Status(c, u.ID)
	if err != nil {
		soraFail(c, serializer.CodeDBError, "Failed to load check-in status", err)
		return
	}
	st.Enabled = cfg.Enabled
	st.MinMB = cfg.MinMB
	st.MaxMB = cfg.MaxMB
	st.TodayPoints = points
	c.JSON(200, serializer.Response{Data: st})
}

// SoraListMails GET /sora/mail
func SoraListMails(c *gin.Context) {
	u := inventory.UserFromContext(c)
	mails, unread, err := sora.ListUserMails(c, u.ID, 50)
	if err != nil {
		soraFail(c, serializer.CodeDBError, "Failed to list mails", err)
		return
	}
	c.JSON(200, serializer.Response{Data: gin.H{"mails": mails, "unread": unread}})
}

// SoraUnreadMails GET /sora/mail/unread
func SoraUnreadMails(c *gin.Context) {
	u := inventory.UserFromContext(c)
	n, err := sora.UnreadCount(c, u.ID)
	if err != nil {
		soraFail(c, serializer.CodeDBError, "Failed to count mails", err)
		return
	}
	c.JSON(200, serializer.Response{Data: gin.H{"unread": n}})
}

// SoraReadMail PUT /sora/mail/:id/read
func SoraReadMail(c *gin.Context) {
	u := inventory.UserFromContext(c)
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil || id <= 0 {
		soraFail(c, serializer.CodeParamErr, "Invalid mail id", nil)
		return
	}
	if err := sora.MarkRead(c, u.ID, id); err != nil {
		if errors.Is(err, sora.ErrMailNotFound) {
			soraFail(c, serializer.CodeNotFound, "Mail not found", nil)
			return
		}
		soraFail(c, serializer.CodeDBError, "Failed to mark mail as read", err)
		return
	}
	SoraUnreadMails(c)
}

// SoraReadAllMails PUT /sora/mail/read
func SoraReadAllMails(c *gin.Context) {
	u := inventory.UserFromContext(c)
	if err := sora.MarkAllRead(c, u.ID); err != nil {
		soraFail(c, serializer.CodeDBError, "Failed to mark mails as read", err)
		return
	}
	SoraUnreadMails(c)
}

type soraUserBrief struct {
	ID    int    `json:"id"`
	Email string `json:"email"`
	Nick  string `json:"nick"`
}

func soraBriefUsers(c *gin.Context, ids []int) map[int]soraUserBrief {
	res := map[int]soraUserBrief{}
	if len(ids) == 0 {
		return res
	}
	users, err := dependency.FromContext(c).DBClient().User.Query().Where(user.IDIn(ids...)).All(c)
	if err != nil {
		return res
	}
	for _, u := range users {
		res[u.ID] = soraUserBrief{ID: u.ID, Email: u.Email, Nick: u.Nick}
	}
	return res
}

type soraAdminMailOut struct {
	sora.AdminMail
	Sender     *soraUserBrief  `json:"sender,omitempty"`
	Recipients []soraUserBrief `json:"recipients"`
}

// SoraAdminListMails GET /admin/sora/mail?page=&page_size=
func SoraAdminListMails(c *gin.Context) {
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "20"))
	mails, total, err := sora.ListAllMails(c, page, pageSize)
	if err != nil {
		soraFail(c, serializer.CodeDBError, "Failed to list mails", err)
		return
	}
	ids := []int{}
	for _, m := range mails {
		ids = append(ids, m.SenderID)
		ids = append(ids, m.RecipientIDs...)
	}
	users := soraBriefUsers(c, ids)
	out := make([]soraAdminMailOut, 0, len(mails))
	for _, m := range mails {
		o := soraAdminMailOut{AdminMail: m, Recipients: []soraUserBrief{}}
		if u, ok := users[m.SenderID]; ok {
			o.Sender = &u
		}
		for _, rid := range m.RecipientIDs {
			if u, ok := users[rid]; ok {
				o.Recipients = append(o.Recipients, u)
			} else {
				o.Recipients = append(o.Recipients, soraUserBrief{ID: rid})
			}
		}
		out = append(out, o)
	}
	c.JSON(200, serializer.Response{Data: gin.H{"mails": out, "total": total}})
}

type soraSendMailReq struct {
	Subject   string `json:"subject"`
	Body      string `json:"body"`
	Broadcast bool   `json:"broadcast"`
	UserIDs   []int  `json:"user_ids"`
}

// SoraAdminSendMail POST /admin/sora/mail
func SoraAdminSendMail(c *gin.Context) {
	var req soraSendMailReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(200, ErrorResponse(err))
		return
	}
	req.Subject = strings.TrimSpace(req.Subject)
	req.Body = strings.TrimRight(strings.ReplaceAll(req.Body, "\r\n", "\n"), " \n\t")
	if req.Subject == "" || utf8.RuneCountInString(req.Subject) > soraMaxSubject {
		soraFail(c, serializer.CodeParamErr, "Subject is required and must be at most 120 characters", nil)
		return
	}
	if strings.TrimSpace(req.Body) == "" || utf8.RuneCountInString(req.Body) > soraMaxBody {
		soraFail(c, serializer.CodeParamErr, "Body is required and must be at most 10000 characters", nil)
		return
	}
	if !req.Broadcast {
		if len(req.UserIDs) == 0 {
			soraFail(c, serializer.CodeParamErr, "Pick at least one recipient", nil)
			return
		}
		found := soraBriefUsers(c, req.UserIDs)
		valid := make([]int, 0, len(found))
		for _, id := range req.UserIDs {
			if _, ok := found[id]; ok {
				valid = append(valid, id)
			}
		}
		if len(valid) == 0 {
			soraFail(c, serializer.CodeParamErr, "Recipients not found", nil)
			return
		}
		req.UserIDs = valid
	}
	sender := inventory.UserFromContext(c)
	id, err := sora.SendMail(c, sender.ID, req.Subject, req.Body, req.Broadcast, req.UserIDs)
	if err != nil {
		soraFail(c, serializer.CodeDBError, "Failed to send mail", err)
		return
	}
	c.JSON(200, serializer.Response{Data: gin.H{"id": id}})
}

// SoraAdminDeleteMail DELETE /admin/sora/mail/:id
func SoraAdminDeleteMail(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil || id <= 0 {
		soraFail(c, serializer.CodeParamErr, "Invalid mail id", nil)
		return
	}
	if err := sora.DeleteMail(c, id); err != nil {
		soraFail(c, serializer.CodeDBError, "Failed to delete mail", err)
		return
	}
	c.JSON(200, serializer.Response{})
}

// SoraAdminSearchUsers GET /admin/sora/users?keyword=
func SoraAdminSearchUsers(c *gin.Context) {
	kw := strings.TrimSpace(c.Query("keyword"))
	all := c.Query("all") == "1"
	q := dependency.FromContext(c).DBClient().User.Query()
	if all {
		kw = ""
	}
	if kw != "" {
		if id, err := strconv.Atoi(kw); err == nil {
			q = q.Where(user.Or(user.EmailContainsFold(kw), user.NickContainsFold(kw), user.ID(id)))
		} else {
			q = q.Where(user.Or(user.EmailContainsFold(kw), user.NickContainsFold(kw)))
		}
	}
	limit := 20
	if all {
		limit = 10000
	}
	users, err := q.Order(ent.Asc(user.FieldID)).Limit(limit).All(c)
	if err != nil {
		soraFail(c, serializer.CodeDBError, "Failed to search users", err)
		return
	}
	out := make([]soraUserBrief, 0, len(users))
	for _, u := range users {
		out = append(out, soraUserBrief{ID: u.ID, Email: u.Email, Nick: u.Nick})
	}
	c.JSON(200, serializer.Response{Data: out})
}
