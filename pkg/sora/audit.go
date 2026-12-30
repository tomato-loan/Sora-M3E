package sora

// 空盒 Sora: audit log (事件) and abuse reports (举报), stored in plain SQL
// tables next to the other Sora tables. Time columns are unix seconds so the
// same range queries work on sqlite, postgres and mysql.

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"strconv"
	"strings"
	"sync"
	"time"
)

const (
	SettingAuditEnabled       = "sora_audit_enabled"
	SettingAuditTypes         = "sora_audit_types"
	SettingAuditRetentionDays = "sora_audit_retention_days"
	SettingAbuseReportEnabled = "sora_abuse_report_enabled"
)

// Audit event types. 0-61 follow the official Cloudreve AuditLogType numbering,
// 100+ are Sora additions.
const (
	AuditServerStart        = 0
	AuditUserSignup         = 1
	AuditUserLoginFailed    = 4
	AuditUserLogin          = 5
	AuditUserTokenRefresh   = 6
	AuditFileCreate         = 7
	AuditFileRename         = 8
	AuditEntityUploaded     = 10
	AuditCopyTo             = 13
	AuditMoveTo             = 14
	AuditDeleteFile         = 15
	AuditMoveToTrash        = 16
	AuditShare              = 17
	AuditShareLinkViewed    = 18
	AuditEditShare          = 24
	AuditDeleteShare        = 25
	AuditLinkAccount        = 44 // 空盒 Sora: third-party sign-in bound
	AuditUnlinkAccount      = 45 // 空盒 Sora: third-party sign-in unbound
	AuditChangeNick         = 46
	AuditChangeAvatar       = 47
	AuditChangePassword     = 49
	AuditEnable2FA          = 50
	AuditDisable2FA         = 51
	AuditReportAbuse        = 58
	AuditUserLogout         = 100
	AuditRestoreFile        = 101
	AuditAdminSettingChange = 102
	AuditAdminUserChange    = 103
	AuditAdminGroupChange   = 104
	AuditAdminShareDelete   = 105
	AuditAdminAbuseHandle   = 106
	// 空盒 Sora batch F: over-quota notice (official numbering).
	AuditUserExceedQuotaNotified = 41
)

// SupportedAuditTypes are the event types Sora actually records.
var SupportedAuditTypes = []int{
	AuditServerStart, AuditUserSignup, AuditUserLoginFailed, AuditUserLogin, AuditUserTokenRefresh,
	AuditFileCreate, AuditFileRename, AuditEntityUploaded, AuditCopyTo, AuditMoveTo, AuditDeleteFile,
	AuditMoveToTrash, AuditShare, AuditShareLinkViewed, AuditEditShare, AuditDeleteShare,
	AuditChangeNick, AuditChangeAvatar, AuditChangePassword, AuditEnable2FA, AuditDisable2FA,
	AuditReportAbuse, AuditLinkAccount, AuditUnlinkAccount, AuditUserLogout, AuditRestoreFile, AuditAdminSettingChange,
	AuditAdminUserChange, AuditAdminGroupChange, AuditAdminShareDelete, AuditAdminAbuseHandle,
	// 空盒 Sora: 增值服务
	AuditPaymentCreated, AuditPointsChange, AuditPaymentPaid, AuditPaymentFulfilled, AuditFulfillFailed,
	AuditStorageAdded, AuditGroupChanged, AuditRedeemGiftCode,
	// 空盒 Sora batch F
	AuditUserExceedQuotaNotified, AuditUserFrozen, AuditUserUnfrozen, AuditSharePurchased,
}

func defaultAuditTypes() string {
	parts := []string{}
	for _, t := range SupportedAuditTypes {
		if t == AuditUserTokenRefresh {
			continue // noisy, off by default
		}
		parts = append(parts, strconv.Itoa(t))
	}
	return strings.Join(parts, ",")
}

func init() {
	DefaultSettings[SettingAuditEnabled] = "1"
	DefaultSettings[SettingAuditTypes] = defaultAuditTypes()
	DefaultSettings[SettingAuditRetentionDays] = "90"
	DefaultSettings[SettingAbuseReportEnabled] = "1"
}

// AddAuditTypes appends event types to a csv type list (used to enable new
// types on installs whose list was saved before the type existed).
func AddAuditTypes(csv string, types ...int) string {
	m := parseTypes(csv)
	out := strings.TrimSpace(csv)
	for _, t := range types {
		if !m[t] {
			if out != "" {
				out += ","
			}
			out += strconv.Itoa(t)
		}
	}
	return out
}

// ReqMetaCtx is the context key for the request IP / user agent.
type ReqMetaCtx struct{}

type ReqMeta struct {
	IP string
	UA string
	// 空盒 Sora batch F: paid share tickets from X-Cr-Purchase-Ticket.
	Tickets []string
}

func initAuditTables(ctx context.Context, pk, text string) error {
	stmts := []string{
		fmt.Sprintf(`CREATE TABLE IF NOT EXISTS sora_audit_logs (
			id %s,
			type INTEGER NOT NULL,
			user_id BIGINT NOT NULL DEFAULT 0,
			ip VARCHAR(64) NOT NULL DEFAULT '',
			user_agent VARCHAR(512) NOT NULL DEFAULT '',
			target VARCHAR(1024) NOT NULL DEFAULT '',
			content %s,
			created_at BIGINT NOT NULL
		)`, pk, text),
		fmt.Sprintf(`CREATE TABLE IF NOT EXISTS sora_abuse_reports (
			id %s,
			share_id BIGINT NOT NULL,
			share_owner_id BIGINT NOT NULL DEFAULT 0,
			reporter_id BIGINT NOT NULL DEFAULT 0,
			reporter_ip VARCHAR(64) NOT NULL DEFAULT '',
			reason INTEGER NOT NULL DEFAULT 0,
			description %s,
			status INTEGER NOT NULL DEFAULT 0,
			handled_by BIGINT NOT NULL DEFAULT 0,
			handled_at BIGINT NOT NULL DEFAULT 0,
			handle_note VARCHAR(255) NOT NULL DEFAULT '',
			created_at BIGINT NOT NULL
		)`, pk, text),
	}
	for _, q := range stmts {
		if _, err := exec(ctx, q); err != nil {
			return fmt.Errorf("sora: create audit table: %w", err)
		}
	}
	if s.dialect != "mysql" {
		for _, q := range []string{
			`CREATE INDEX IF NOT EXISTS idx_sora_audit_created ON sora_audit_logs (created_at)`,
			`CREATE INDEX IF NOT EXISTS idx_sora_audit_type ON sora_audit_logs (type)`,
			`CREATE INDEX IF NOT EXISTS idx_sora_audit_user ON sora_audit_logs (user_id)`,
			`CREATE INDEX IF NOT EXISTS idx_sora_abuse_status ON sora_abuse_reports (status)`,
		} {
			if _, err := exec(ctx, q); err != nil {
				return fmt.Errorf("sora: create audit index: %w", err)
			}
		}
	}
	auditOnce.Do(func() {
		Record(ctx, AuditServerStart, 0, "", nil)
		go pruneLoop()
	})
	return nil
}

// ---------- config (cached, read straight from the settings table) ----------

type auditConfig struct {
	enabled   bool
	types     map[int]bool
	retention int
	abuse     bool
	loaded    time.Time
}

var (
	cfgMu     sync.Mutex
	cfg       auditConfig
	auditOnce sync.Once
)

func readSettings(ctx context.Context, names ...string) map[string]string {
	res := map[string]string{}
	if s.db == nil || len(names) == 0 {
		return res
	}
	ph := strings.TrimSuffix(strings.Repeat("?,", len(names)), ",")
	args := make([]any, len(names))
	for i, n := range names {
		args[i] = n
	}
	rows, err := query(ctx, `SELECT name, value FROM settings WHERE name IN (`+ph+`)`, args...)
	if err != nil {
		return res
	}
	defer rows.Close()
	for rows.Next() {
		var n string
		var v sql.NullString
		if rows.Scan(&n, &v) == nil {
			res[n] = v.String
		}
	}
	return res
}

func parseTypes(v string) map[int]bool {
	m := map[int]bool{}
	for _, p := range strings.Split(v, ",") {
		if n, err := strconv.Atoi(strings.TrimSpace(p)); err == nil {
			m[n] = true
		}
	}
	return m
}

func config(ctx context.Context) auditConfig {
	cfgMu.Lock()
	defer cfgMu.Unlock()
	if !cfg.loaded.IsZero() && time.Since(cfg.loaded) < 30*time.Second {
		return cfg
	}
	vals := readSettings(ctx, SettingAuditEnabled, SettingAuditTypes, SettingAuditRetentionDays, SettingAbuseReportEnabled)
	get := func(k string) string {
		if v, ok := vals[k]; ok {
			return v
		}
		return DefaultSettings[k]
	}
	c := auditConfig{loaded: time.Now()}
	c.enabled = get(SettingAuditEnabled) == "1" || get(SettingAuditEnabled) == "true"
	c.types = parseTypes(get(SettingAuditTypes))
	c.retention, _ = strconv.Atoi(strings.TrimSpace(get(SettingAuditRetentionDays)))
	c.abuse = get(SettingAbuseReportEnabled) == "1" || get(SettingAbuseReportEnabled) == "true"
	cfg = c
	return c
}

// ReloadConfig drops the cached config (called after admin saves settings).
func ReloadConfig() {
	cfgMu.Lock()
	cfg.loaded = time.Time{}
	cfgMu.Unlock()
	reloadVas() // 空盒 Sora: VAS settings may have changed too
}

// AuditOn reports whether the given event type should be recorded.
func AuditOn(ctx context.Context, t int) bool {
	if s.db == nil {
		return false
	}
	c := config(ctx)
	return c.enabled && c.types[t]
}

// AuditAny reports whether audit logging is enabled at all.
func AuditAny(ctx context.Context) bool {
	if s.db == nil {
		return false
	}
	return config(ctx).enabled
}

// AbuseReportEnabled reports whether visitors may report shares.
func AbuseReportEnabled(ctx context.Context) bool {
	if s.db == nil {
		return false
	}
	return config(ctx).abuse
}

// ---------- audit log ----------

type AuditEntry struct {
	ID        int64           `json:"id"`
	Type      int             `json:"type"`
	UserID    int             `json:"user_id"`
	IP        string          `json:"ip"`
	UserAgent string          `json:"user_agent"`
	Target    string          `json:"target"`
	Content   json.RawMessage `json:"content,omitempty"`
	CreatedAt time.Time       `json:"created_at"`
}

func trunc(v string, n int) string {
	if len(v) <= n {
		return v
	}
	// cut on a rune boundary
	for n > 0 && (v[n]&0xC0) == 0x80 {
		n--
	}
	return v[:n]
}

// Record stores one audit event if that type is enabled. Errors are swallowed:
// auditing must never break the action being audited.
func Record(ctx context.Context, t int, uid int, target string, content map[string]any) {
	if !AuditOn(ctx, t) {
		return
	}
	meta, _ := ctx.Value(ReqMetaCtx{}).(ReqMeta)
	var raw []byte
	if len(content) > 0 {
		raw, _ = json.Marshal(content)
	}
	_, _ = exec(context.WithoutCancel(ctx), `INSERT INTO sora_audit_logs (type, user_id, ip, user_agent, target, content, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
		t, uid, trunc(meta.IP, 64), trunc(meta.UA, 512), trunc(target, 1024), string(raw), time.Now().Unix())
}

type AuditFilter struct {
	Types  []int
	UserID int
	IP     string
	From   int64
	To     int64
	Target string
}

func (f AuditFilter) where() (string, []any) {
	conds := []string{}
	args := []any{}
	if len(f.Types) > 0 {
		ph := strings.TrimSuffix(strings.Repeat("?,", len(f.Types)), ",")
		conds = append(conds, "type IN ("+ph+")")
		for _, t := range f.Types {
			args = append(args, t)
		}
	}
	if f.UserID > 0 {
		conds = append(conds, "user_id = ?")
		args = append(args, f.UserID)
	}
	if f.IP != "" {
		conds = append(conds, "ip LIKE ?")
		args = append(args, f.IP+"%")
	}
	if f.Target != "" {
		conds = append(conds, "target LIKE ?")
		args = append(args, "%"+f.Target+"%")
	}
	if f.From > 0 {
		conds = append(conds, "created_at >= ?")
		args = append(args, f.From)
	}
	if f.To > 0 {
		conds = append(conds, "created_at <= ?")
		args = append(args, f.To)
	}
	if len(conds) == 0 {
		return "", args
	}
	return " WHERE " + strings.Join(conds, " AND "), args
}

func ListAudit(ctx context.Context, f AuditFilter, page, pageSize int) ([]AuditEntry, int, error) {
	if s.db == nil {
		return nil, 0, ErrNotReady
	}
	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 200 {
		pageSize = 20
	}
	w, args := f.where()
	var total int
	if err := queryRow(ctx, `SELECT COUNT(*) FROM sora_audit_logs`+w, args...).Scan(&total); err != nil {
		return nil, 0, err
	}
	rows, err := query(ctx, `SELECT id, type, user_id, ip, user_agent, target, content, created_at FROM sora_audit_logs`+w+
		` ORDER BY id DESC LIMIT ? OFFSET ?`, append(args, pageSize, (page-1)*pageSize)...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()
	res := []AuditEntry{}
	for rows.Next() {
		var e AuditEntry
		var content sql.NullString
		var ts int64
		if err := rows.Scan(&e.ID, &e.Type, &e.UserID, &e.IP, &e.UserAgent, &e.Target, &content, &ts); err != nil {
			return nil, 0, err
		}
		if content.String != "" && json.Valid([]byte(content.String)) {
			e.Content = json.RawMessage(content.String)
		}
		e.CreatedAt = time.Unix(ts, 0)
		res = append(res, e)
	}
	return res, total, rows.Err()
}

// CleanupAudit deletes events created before `before` (unix), optionally only of some types.
func CleanupAudit(ctx context.Context, before int64, types []int) (int64, error) {
	if s.db == nil {
		return 0, ErrNotReady
	}
	f := AuditFilter{Types: types, To: before}
	w, args := f.where()
	r, err := exec(ctx, `DELETE FROM sora_audit_logs`+w, args...)
	if err != nil {
		return 0, err
	}
	n, _ := r.RowsAffected()
	return n, nil
}

func pruneLoop() {
	time.Sleep(2 * time.Minute)
	for {
		ctx := context.Background()
		c := config(ctx)
		if c.retention > 0 {
			_, _ = CleanupAudit(ctx, time.Now().Add(-time.Duration(c.retention)*24*time.Hour).Unix(), nil)
		}
		time.Sleep(6 * time.Hour)
	}
}

// ---------- abuse reports ----------

const (
	AbuseStatusPending   = 0
	AbuseStatusHandled   = 1
	AbuseStatusDismissed = 2
)

var ErrReportNotFound = errors.New("report not found")

type AbuseReport struct {
	ID           int64     `json:"id"`
	ShareID      int       `json:"share_id"`
	ShareOwnerID int       `json:"share_owner_id"`
	ReporterID   int       `json:"reporter_id"`
	ReporterIP   string    `json:"reporter_ip"`
	Reason       int       `json:"reason"`
	Description  string    `json:"description"`
	Status       int       `json:"status"`
	HandledBy    int       `json:"handled_by"`
	HandledAt    int64     `json:"handled_at"`
	HandleNote   string    `json:"handle_note"`
	CreatedAt    time.Time `json:"created_at"`
}

func CreateReport(ctx context.Context, r *AbuseReport) error {
	if s.db == nil {
		return ErrNotReady
	}
	_, err := exec(ctx, `INSERT INTO sora_abuse_reports (share_id, share_owner_id, reporter_id, reporter_ip, reason, description, status, created_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?)`,
		r.ShareID, r.ShareOwnerID, r.ReporterID, trunc(r.ReporterIP, 64), r.Reason, r.Description, time.Now().Unix())
	return err
}

func scanReport(sc interface{ Scan(...any) error }) (*AbuseReport, error) {
	var r AbuseReport
	var desc sql.NullString
	var ts int64
	if err := sc.Scan(&r.ID, &r.ShareID, &r.ShareOwnerID, &r.ReporterID, &r.ReporterIP, &r.Reason, &desc, &r.Status, &r.HandledBy, &r.HandledAt, &r.HandleNote, &ts); err != nil {
		return nil, err
	}
	r.Description = desc.String
	r.CreatedAt = time.Unix(ts, 0)
	return &r, nil
}

const reportCols = `id, share_id, share_owner_id, reporter_id, reporter_ip, reason, description, status, handled_by, handled_at, handle_note, created_at`

// ListReports lists reports; status < 0 means all.
func ListReports(ctx context.Context, status, page, pageSize int) ([]AbuseReport, int, int, error) {
	if s.db == nil {
		return nil, 0, 0, ErrNotReady
	}
	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 200 {
		pageSize = 20
	}
	w := ""
	args := []any{}
	if status >= 0 {
		w = " WHERE status = ?"
		args = append(args, status)
	}
	var total, pending int
	if err := queryRow(ctx, `SELECT COUNT(*) FROM sora_abuse_reports`+w, args...).Scan(&total); err != nil {
		return nil, 0, 0, err
	}
	_ = queryRow(ctx, `SELECT COUNT(*) FROM sora_abuse_reports WHERE status = 0`).Scan(&pending)
	rows, err := query(ctx, `SELECT `+reportCols+` FROM sora_abuse_reports`+w+` ORDER BY id DESC LIMIT ? OFFSET ?`,
		append(args, pageSize, (page-1)*pageSize)...)
	if err != nil {
		return nil, 0, 0, err
	}
	defer rows.Close()
	res := []AbuseReport{}
	for rows.Next() {
		r, err := scanReport(rows)
		if err != nil {
			return nil, 0, 0, err
		}
		res = append(res, *r)
	}
	return res, total, pending, rows.Err()
}

func GetReport(ctx context.Context, id int64) (*AbuseReport, error) {
	if s.db == nil {
		return nil, ErrNotReady
	}
	r, err := scanReport(queryRow(ctx, `SELECT `+reportCols+` FROM sora_abuse_reports WHERE id = ?`, id))
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrReportNotFound
	}
	return r, err
}

// SetReportStatus updates one report. When allForShare is true every pending
// report of the same share is closed with the same status.
func SetReportStatus(ctx context.Context, id int64, status, adminID int, note string, allForShare bool) error {
	r, err := GetReport(ctx, id)
	if err != nil {
		return err
	}
	now := time.Now().Unix()
	if _, err := exec(ctx, `UPDATE sora_abuse_reports SET status = ?, handled_by = ?, handled_at = ?, handle_note = ? WHERE id = ?`,
		status, adminID, now, trunc(note, 255), id); err != nil {
		return err
	}
	if allForShare {
		_, err = exec(ctx, `UPDATE sora_abuse_reports SET status = ?, handled_by = ?, handled_at = ?, handle_note = ? WHERE share_id = ? AND status = 0`,
			status, adminID, now, trunc(note, 255), r.ShareID)
	}
	return err
}

func DeleteReports(ctx context.Context, ids []int64) error {
	if s.db == nil {
		return ErrNotReady
	}
	for _, id := range ids {
		if _, err := exec(ctx, `DELETE FROM sora_abuse_reports WHERE id = ?`, id); err != nil {
			return err
		}
	}
	return nil
}

// ---------- simple in-memory rate limiter for anonymous endpoints ----------

type rl struct {
	mu   sync.Mutex
	hits map[string][]time.Time
}

var limiter = &rl{hits: map[string][]time.Time{}}

// Allow returns false if key already made `max` calls within `window`.
func Allow(key string, max int, window time.Duration) bool {
	limiter.mu.Lock()
	defer limiter.mu.Unlock()
	now := time.Now()
	if len(limiter.hits) > 10000 {
		for k, v := range limiter.hits {
			if len(v) == 0 || now.Sub(v[len(v)-1]) > 24*time.Hour {
				delete(limiter.hits, k)
			}
		}
	}
	kept := limiter.hits[key][:0]
	for _, t := range limiter.hits[key] {
		if now.Sub(t) < window {
			kept = append(kept, t)
		}
	}
	if len(kept) >= max {
		limiter.hits[key] = kept
		return false
	}
	limiter.hits[key] = append(kept, now)
	return true
}
