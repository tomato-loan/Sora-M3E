// Package sora holds the 空盒 Sora additions to Cloudreve: daily check-in
// storage bonus and in-site mail. Data lives in plain SQL tables in the same
// database (created with CREATE TABLE IF NOT EXISTS on startup), so the ent
// schema and its migrations stay untouched.
package sora

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"math/rand"
	"strconv"
	"strings"
	"sync"
	"time"
)

const (
	SettingCheckinEnabled = "sora_checkin_enabled"
	SettingCheckinMinMB   = "sora_checkin_min_mb"
	SettingCheckinMaxMB   = "sora_checkin_max_mb"

	MB = int64(1024 * 1024)
)

// DefaultSettings are inserted on startup when missing.
var DefaultSettings = map[string]string{
	SettingCheckinEnabled: "1",
	SettingCheckinMinMB:   "10",
	SettingCheckinMaxMB:   "100",
}

var (
	ErrAlreadyCheckedIn = errors.New("already checked in today")
	ErrNotReady         = errors.New("sora store is not initialized")
	ErrMailNotFound     = errors.New("mail not found")

	// China has no DST, a fixed zone avoids depending on tzdata.
	dayZone = time.FixedZone("CST", 8*3600)
)

type store struct {
	db      *sql.DB
	dialect string // sqlite, postgres, mysql

	mu    sync.RWMutex
	bonus map[int]int64
	ready bool
}

var s = &store{bonus: map[int]int64{}}

// SetDB is called once the raw database handle is opened.
func SetDB(db *sql.DB, dbType string) {
	d := strings.ToLower(dbType)
	switch {
	case strings.Contains(d, "postgres"):
		d = "postgres"
	case strings.Contains(d, "mysql"), strings.Contains(d, "mssql"):
		d = "mysql"
	default:
		d = "sqlite"
	}
	s.db = db
	s.dialect = d
}

// rebind converts ? placeholders to $n for postgres.
func rebind(q string) string {
	if s.dialect != "postgres" {
		return q
	}
	var b strings.Builder
	n := 0
	for _, c := range q {
		if c == '?' {
			n++
			b.WriteString("$" + strconv.Itoa(n))
			continue
		}
		b.WriteRune(c)
	}
	return b.String()
}

func exec(ctx context.Context, q string, args ...any) (sql.Result, error) {
	return s.db.ExecContext(ctx, rebind(q), args...)
}

func query(ctx context.Context, q string, args ...any) (*sql.Rows, error) {
	return s.db.QueryContext(ctx, rebind(q), args...)
}

func queryRow(ctx context.Context, q string, args ...any) *sql.Row {
	return s.db.QueryRowContext(ctx, rebind(q), args...)
}

// Init creates tables and loads the per-user bonus cache.
func Init(ctx context.Context) error {
	if s.db == nil {
		return ErrNotReady
	}

	pk := "INTEGER PRIMARY KEY AUTOINCREMENT"
	ts := "TIMESTAMP"
	text := "TEXT"
	switch s.dialect {
	case "postgres":
		pk = "BIGSERIAL PRIMARY KEY"
		ts = "TIMESTAMPTZ"
	case "mysql":
		pk = "BIGINT AUTO_INCREMENT PRIMARY KEY"
		ts = "DATETIME"
		text = "MEDIUMTEXT"
	}

	stmts := []string{
		fmt.Sprintf(`CREATE TABLE IF NOT EXISTS sora_checkins (
			id %s,
			user_id BIGINT NOT NULL,
			day VARCHAR(10) NOT NULL,
			bonus_bytes BIGINT NOT NULL,
			created_at %s NOT NULL,
			UNIQUE (user_id, day)
		)`, pk, ts),
		fmt.Sprintf(`CREATE TABLE IF NOT EXISTS sora_mails (
			id %s,
			subject VARCHAR(255) NOT NULL,
			body %s NOT NULL,
			sender_id BIGINT NOT NULL,
			is_broadcast SMALLINT NOT NULL DEFAULT 0,
			created_at %s NOT NULL
		)`, pk, text, ts),
		`CREATE TABLE IF NOT EXISTS sora_mail_recipients (
			mail_id BIGINT NOT NULL,
			user_id BIGINT NOT NULL,
			PRIMARY KEY (mail_id, user_id)
		)`,
		fmt.Sprintf(`CREATE TABLE IF NOT EXISTS sora_mail_reads (
			mail_id BIGINT NOT NULL,
			user_id BIGINT NOT NULL,
			read_at %s NOT NULL,
			PRIMARY KEY (mail_id, user_id)
		)`, ts),
	}
	for _, q := range stmts {
		if _, err := exec(ctx, q); err != nil {
			return fmt.Errorf("sora: create table: %w", err)
		}
	}
	// Secondary indexes; MySQL has no IF NOT EXISTS for indexes, ignore duplicates there.
	idx := []string{
		`CREATE INDEX IF NOT EXISTS idx_sora_mail_recipients_user ON sora_mail_recipients (user_id)`,
		`CREATE INDEX IF NOT EXISTS idx_sora_mail_reads_user ON sora_mail_reads (user_id)`,
	}
	if s.dialect != "mysql" {
		for _, q := range idx {
			if _, err := exec(ctx, q); err != nil {
				return fmt.Errorf("sora: create index: %w", err)
			}
		}
	}

	// 空盒 Sora: audit log + abuse report tables.
	if err := initAuditTables(ctx, pk, text); err != nil {
		return err
	}
	// 空盒 Sora: third-party sign-in bindings.
	if err := initSSOTables(ctx, pk); err != nil {
		return err
	}
	// 空盒 Sora: 增值服务 (points, storage packs, group subscriptions, orders, redeem codes).
	if err := initVasTables(ctx, pk, text); err != nil {
		return err
	}
	// 空盒 Sora batch F: paid shares + over-quota tracking.
	if err := initBatchFTables(ctx, pk); err != nil {
		return err
	}
	startVasLoop()

	rows, err := query(ctx, `SELECT user_id, SUM(bonus_bytes) FROM sora_checkins GROUP BY user_id`)
	if err != nil {
		return fmt.Errorf("sora: load bonus: %w", err)
	}
	defer rows.Close()
	m := map[int]int64{}
	for rows.Next() {
		var uid int
		var sum int64
		if err := rows.Scan(&uid, &sum); err != nil {
			return err
		}
		m[uid] = sum
	}
	if err := rows.Err(); err != nil {
		return err
	}

	s.mu.Lock()
	s.bonus = m
	s.ready = true
	s.mu.Unlock()
	return nil
}

// BonusBytes returns the permanent extra storage a user earned from check-ins.
// Served from memory, so it is safe to call inside other DB transactions.
func BonusBytes(uid int) int64 {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.bonus[uid]
}

var now = time.Now

// Today returns the current check-in day (Asia/Shanghai).
func Today() string { return now().In(dayZone).Format("2006-01-02") }

// NextReset returns the next 00:00 Asia/Shanghai.
func NextReset() time.Time {
	t := now().In(dayZone)
	return time.Date(t.Year(), t.Month(), t.Day(), 0, 0, 0, 0, dayZone).AddDate(0, 0, 1)
}

// ---------- Check-in ----------

type CheckinStatus struct {
	Enabled    bool   `json:"enabled"`
	CheckedIn  bool   `json:"checked_in"`
	Today      string `json:"today"`
	TodayBonus int64  `json:"today_bonus"`
	TotalBonus int64  `json:"total_bonus"`
	Streak     int    `json:"streak"`
	MinMB      int64  `json:"min_mb"`
	MaxMB      int64  `json:"max_mb"`
	NextReset  int64  `json:"next_reset"` // unix ms
	// 空盒 Sora: points granted by this check-in (增值服务)
	TodayPoints int64 `json:"today_points,omitempty"`
}

func Status(ctx context.Context, uid int) (*CheckinStatus, error) {
	if !s.ready {
		return nil, ErrNotReady
	}
	today := Today()
	st := &CheckinStatus{Today: today, TotalBonus: BonusBytes(uid), NextReset: NextReset().UnixMilli()}
	err := queryRow(ctx, `SELECT bonus_bytes FROM sora_checkins WHERE user_id = ? AND day = ?`, uid, today).Scan(&st.TodayBonus)
	if err == nil {
		st.CheckedIn = true
	} else if !errors.Is(err, sql.ErrNoRows) {
		return nil, err
	}
	streak, err := streakOf(ctx, uid)
	if err != nil {
		return nil, err
	}
	st.Streak = streak
	return st, nil
}

func streakOf(ctx context.Context, uid int) (int, error) {
	rows, err := query(ctx, `SELECT day FROM sora_checkins WHERE user_id = ? ORDER BY day DESC LIMIT 1000`, uid)
	if err != nil {
		return 0, err
	}
	defer rows.Close()
	cur := now().In(dayZone)
	expect := cur.Format("2006-01-02")
	yesterday := cur.AddDate(0, 0, -1).Format("2006-01-02")
	streak := 0
	first := true
	for rows.Next() {
		var d string
		if err := rows.Scan(&d); err != nil {
			return 0, err
		}
		if first {
			first = false
			if d != expect {
				if d != yesterday {
					return 0, nil
				}
				expect = yesterday
			}
		}
		if d != expect {
			break
		}
		streak++
		t, _ := time.ParseInLocation("2006-01-02", expect, dayZone)
		expect = t.AddDate(0, 0, -1).Format("2006-01-02")
	}
	return streak, rows.Err()
}

// RandomBonus picks a whole number of MB in [min, max].
func RandomBonus(minMB, maxMB int64) int64 {
	if minMB < 0 {
		minMB = 0
	}
	if maxMB < minMB {
		minMB, maxMB = maxMB, minMB
		if minMB < 0 {
			minMB = 0
		}
	}
	mb := minMB
	if maxMB > minMB {
		mb = minMB + rand.Int63n(maxMB-minMB+1)
	}
	return mb * MB
}

// Checkin records today's check-in. The unique (user_id, day) constraint makes
// concurrent duplicates fail.
func Checkin(ctx context.Context, uid int, bonus int64) error {
	if !s.ready {
		return ErrNotReady
	}
	today := Today()
	var exists int
	err := queryRow(ctx, `SELECT COUNT(*) FROM sora_checkins WHERE user_id = ? AND day = ?`, uid, today).Scan(&exists)
	if err != nil {
		return err
	}
	if exists > 0 {
		return ErrAlreadyCheckedIn
	}
	if _, err := exec(ctx, `INSERT INTO sora_checkins (user_id, day, bonus_bytes, created_at) VALUES (?, ?, ?, ?)`,
		uid, today, bonus, now().UTC()); err != nil {
		msg := strings.ToLower(err.Error())
		if strings.Contains(msg, "unique") || strings.Contains(msg, "duplicate") || strings.Contains(msg, "constraint") {
			return ErrAlreadyCheckedIn
		}
		return err
	}
	s.mu.Lock()
	s.bonus[uid] += bonus
	s.mu.Unlock()
	return nil
}

// ---------- Mail ----------

type Mail struct {
	ID          int       `json:"id"`
	Subject     string    `json:"subject"`
	Body        string    `json:"body"`
	SenderID    int       `json:"sender_id"`
	IsBroadcast bool      `json:"is_broadcast"`
	CreatedAt   time.Time `json:"created_at"`
	Read        bool      `json:"read"`
}

type AdminMail struct {
	Mail
	RecipientIDs []int `json:"recipient_ids"`
	ReadCount    int   `json:"read_count"`
}

func boolInt(b bool) int {
	if b {
		return 1
	}
	return 0
}

// SendMail stores a mail. recipients is ignored when broadcast is true.
func SendMail(ctx context.Context, senderID int, subject, body string, broadcast bool, recipients []int) (int, error) {
	if !s.ready {
		return 0, ErrNotReady
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return 0, err
	}
	defer tx.Rollback()

	created := now().UTC()
	var id int64
	if s.dialect == "postgres" {
		err = tx.QueryRowContext(ctx, rebind(`INSERT INTO sora_mails (subject, body, sender_id, is_broadcast, created_at) VALUES (?, ?, ?, ?, ?) RETURNING id`),
			subject, body, senderID, boolInt(broadcast), created).Scan(&id)
		if err != nil {
			return 0, err
		}
	} else {
		res, err := tx.ExecContext(ctx, `INSERT INTO sora_mails (subject, body, sender_id, is_broadcast, created_at) VALUES (?, ?, ?, ?, ?)`,
			subject, body, senderID, boolInt(broadcast), created)
		if err != nil {
			return 0, err
		}
		if id, err = res.LastInsertId(); err != nil {
			return 0, err
		}
	}

	if !broadcast {
		seen := map[int]bool{}
		for _, uid := range recipients {
			if uid <= 0 || seen[uid] {
				continue
			}
			seen[uid] = true
			if _, err := tx.ExecContext(ctx, rebind(`INSERT INTO sora_mail_recipients (mail_id, user_id) VALUES (?, ?)`), id, uid); err != nil {
				return 0, err
			}
		}
	}
	return int(id), tx.Commit()
}

const userMailFilter = `(m.is_broadcast = 1 OR EXISTS (SELECT 1 FROM sora_mail_recipients r WHERE r.mail_id = m.id AND r.user_id = ?))`

// ListUserMails returns the newest mails visible to a user and the unread count.
func ListUserMails(ctx context.Context, uid int, limit int) ([]Mail, int, error) {
	if !s.ready {
		return nil, 0, ErrNotReady
	}
	if limit <= 0 || limit > 200 {
		limit = 50
	}
	rows, err := query(ctx, `SELECT m.id, m.subject, m.body, m.sender_id, m.is_broadcast, m.created_at,
			CASE WHEN rd.mail_id IS NULL THEN 0 ELSE 1 END
		FROM sora_mails m
		LEFT JOIN sora_mail_reads rd ON rd.mail_id = m.id AND rd.user_id = ?
		WHERE `+userMailFilter+`
		ORDER BY m.created_at DESC, m.id DESC
		LIMIT `+strconv.Itoa(limit), uid, uid)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()
	res := make([]Mail, 0)
	for rows.Next() {
		var m Mail
		var bc, rd int
		if err := rows.Scan(&m.ID, &m.Subject, &m.Body, &m.SenderID, &bc, &m.CreatedAt, &rd); err != nil {
			return nil, 0, err
		}
		m.IsBroadcast = bc == 1
		m.Read = rd == 1
		res = append(res, m)
	}
	if err := rows.Err(); err != nil {
		return nil, 0, err
	}
	unread, err := UnreadCount(ctx, uid)
	return res, unread, err
}

func UnreadCount(ctx context.Context, uid int) (int, error) {
	var n int
	err := queryRow(ctx, `SELECT COUNT(*) FROM sora_mails m
		WHERE `+userMailFilter+`
		AND NOT EXISTS (SELECT 1 FROM sora_mail_reads rd WHERE rd.mail_id = m.id AND rd.user_id = ?)`, uid, uid).Scan(&n)
	return n, err
}

func canSee(ctx context.Context, uid, mailID int) (bool, error) {
	var n int
	err := queryRow(ctx, `SELECT COUNT(*) FROM sora_mails m WHERE m.id = ? AND `+userMailFilter, mailID, uid).Scan(&n)
	return n > 0, err
}

func markRead(ctx context.Context, uid, mailID int) error {
	var n int
	if err := queryRow(ctx, `SELECT COUNT(*) FROM sora_mail_reads WHERE mail_id = ? AND user_id = ?`, mailID, uid).Scan(&n); err != nil {
		return err
	}
	if n > 0 {
		return nil
	}
	_, err := exec(ctx, `INSERT INTO sora_mail_reads (mail_id, user_id, read_at) VALUES (?, ?, ?)`, mailID, uid, now().UTC())
	if err != nil && strings.Contains(strings.ToLower(err.Error()), "unique") {
		return nil
	}
	return err
}

func MarkRead(ctx context.Context, uid, mailID int) error {
	if !s.ready {
		return ErrNotReady
	}
	ok, err := canSee(ctx, uid, mailID)
	if err != nil {
		return err
	}
	if !ok {
		return ErrMailNotFound
	}
	return markRead(ctx, uid, mailID)
}

func MarkAllRead(ctx context.Context, uid int) error {
	if !s.ready {
		return ErrNotReady
	}
	rows, err := query(ctx, `SELECT m.id FROM sora_mails m
		WHERE `+userMailFilter+`
		AND NOT EXISTS (SELECT 1 FROM sora_mail_reads rd WHERE rd.mail_id = m.id AND rd.user_id = ?)`, uid, uid)
	if err != nil {
		return err
	}
	ids := []int{}
	for rows.Next() {
		var id int
		if err := rows.Scan(&id); err != nil {
			rows.Close()
			return err
		}
		ids = append(ids, id)
	}
	rows.Close()
	for _, id := range ids {
		if err := markRead(ctx, uid, id); err != nil {
			return err
		}
	}
	return nil
}

// ListAllMails is the admin view, newest first.
func ListAllMails(ctx context.Context, page, pageSize int) ([]AdminMail, int, error) {
	if !s.ready {
		return nil, 0, ErrNotReady
	}
	if pageSize <= 0 || pageSize > 100 {
		pageSize = 20
	}
	if page <= 0 {
		page = 1
	}
	var total int
	if err := queryRow(ctx, `SELECT COUNT(*) FROM sora_mails`).Scan(&total); err != nil {
		return nil, 0, err
	}
	rows, err := query(ctx, `SELECT m.id, m.subject, m.body, m.sender_id, m.is_broadcast, m.created_at,
			(SELECT COUNT(*) FROM sora_mail_reads rd WHERE rd.mail_id = m.id)
		FROM sora_mails m ORDER BY m.created_at DESC, m.id DESC
		LIMIT `+strconv.Itoa(pageSize)+` OFFSET `+strconv.Itoa((page-1)*pageSize))
	if err != nil {
		return nil, 0, err
	}
	res := make([]AdminMail, 0)
	for rows.Next() {
		var m AdminMail
		var bc int
		if err := rows.Scan(&m.ID, &m.Subject, &m.Body, &m.SenderID, &bc, &m.CreatedAt, &m.ReadCount); err != nil {
			rows.Close()
			return nil, 0, err
		}
		m.IsBroadcast = bc == 1
		m.RecipientIDs = []int{}
		res = append(res, m)
	}
	rows.Close()
	for i := range res {
		if res[i].IsBroadcast {
			continue
		}
		r, err := query(ctx, `SELECT user_id FROM sora_mail_recipients WHERE mail_id = ? ORDER BY user_id`, res[i].ID)
		if err != nil {
			return nil, 0, err
		}
		for r.Next() {
			var uid int
			if err := r.Scan(&uid); err != nil {
				r.Close()
				return nil, 0, err
			}
			res[i].RecipientIDs = append(res[i].RecipientIDs, uid)
		}
		r.Close()
	}
	return res, total, nil
}

func DeleteMail(ctx context.Context, id int) error {
	if !s.ready {
		return ErrNotReady
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	for _, q := range []string{
		`DELETE FROM sora_mail_reads WHERE mail_id = ?`,
		`DELETE FROM sora_mail_recipients WHERE mail_id = ?`,
		`DELETE FROM sora_mails WHERE id = ?`,
	} {
		if _, err := tx.ExecContext(ctx, rebind(q), id); err != nil {
			return err
		}
	}
	return tx.Commit()
}

// ForgetUser removes a deleted user's rows so their bonus does not linger.
func ForgetUser(ctx context.Context, uid int) {
	if !s.ready {
		return
	}
	exec(ctx, `DELETE FROM sora_checkins WHERE user_id = ?`, uid)
	exec(ctx, `DELETE FROM sora_mail_recipients WHERE user_id = ?`, uid)
	exec(ctx, `DELETE FROM sora_mail_reads WHERE user_id = ?`, uid)
	ForgetVasUser(ctx, uid)
	s.mu.Lock()
	delete(s.bonus, uid)
	s.mu.Unlock()
}
