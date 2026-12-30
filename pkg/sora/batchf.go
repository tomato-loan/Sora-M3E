package sora

// 空盒 Sora batch F: the remaining Cloudreve Pro features — site announcement,
// app links, initial share shortcuts, sign-up email domain filter, SSO avatar,
// paid shares (积分/付费分享, anonymous purchase, sharer commission) and the
// over-quota freeze (封禁缓冲期). Data lives in plain SQL tables; prices are kept
// in memory so the share gate never reads the DB inside another transaction.

import (
	"context"
	"crypto/rand"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"strconv"
	"strings"
	"sync"
	"time"
)

const (
	SettingAnnouncement      = "sora_announcement"
	SettingAppFeedback       = "sora_app_feedback_url"
	SettingAppForum          = "sora_app_forum_url"
	SettingDefaultSymbolics  = "sora_default_symbolics"
	SettingEmailFilter       = "sora_email_filter" // 0 off, 1 whitelist, 2 blacklist
	SettingEmailFilterRules  = "sora_email_filter_rules"
	SettingSSOAvatar         = "sora_sso_avatar"
	SettingShareSell         = "sora_share_sell"
	SettingShareCommission   = "sora_share_commission"
	SettingShareAnonPurchase = "sora_share_anon_purchase"
	SettingBanBuffer         = "sora_vas_ban_buffer"

	KindShare = "share"

	// AuditUserFrozen / AuditUserUnfrozen: Sora-only types (custom range 100+).
	AuditUserFrozen   = 107
	AuditUserUnfrozen = 108
	// AuditSharePurchased: someone bought access to a paid share.
	AuditSharePurchased = 109
)

var (
	ErrShareNotForSale = errors.New("this share is not for sale")
	// ErrShareCashOnly: paid shares are bought with money only (batch G).
	ErrShareCashOnly = errors.New("付费分享只能在线付款")
	ErrAlreadyBought = errors.New("already purchased")
)

func init() {
	for k, v := range map[string]string{
		SettingAnnouncement:      "",
		SettingAppFeedback:       "",
		SettingAppForum:          "",
		SettingDefaultSymbolics:  "[]",
		SettingEmailFilter:       "0",
		SettingEmailFilterRules:  "",
		SettingSSOAvatar:         "1",
		SettingShareSell:         "0",
		SettingShareCommission:   "80",
		SettingShareAnonPurchase: "0",
		SettingBanBuffer:         "0",
	} {
		DefaultSettings[k] = v
	}
}

// ---------- misc config ----------

type MiscConfig struct {
	Announcement     string
	AppFeedback      string
	AppForum         string
	DefaultSymbolics []int
	EmailFilter      int
	EmailRules       []string
	SSOAvatar        bool
	ShareSell        bool
	ShareCommission  int64
	ShareAnonBuy     bool
	BanBuffer        int64 // seconds, 0 = disabled
	loaded           time.Time
}

var (
	miscMu  sync.Mutex
	miscCfg *MiscConfig
)

func reloadMisc() {
	miscMu.Lock()
	miscCfg = nil
	miscMu.Unlock()
}

// LoadMisc reads batch F settings (cached 15s). Never call it inside an open
// write transaction on sqlite.
func LoadMisc(ctx context.Context) *MiscConfig {
	miscMu.Lock()
	defer miscMu.Unlock()
	if miscCfg != nil && time.Since(miscCfg.loaded) < 15*time.Second {
		return miscCfg
	}
	vals := readSettings(ctx, SettingAnnouncement, SettingAppFeedback, SettingAppForum, SettingDefaultSymbolics, SettingEmailFilter,
		SettingEmailFilterRules, SettingSSOAvatar, SettingShareSell, SettingShareCommission, SettingShareAnonPurchase, SettingBanBuffer)
	get := func(k string) string {
		if v, ok := vals[k]; ok {
			return v
		}
		return DefaultSettings[k]
	}
	c := &MiscConfig{loaded: time.Now()}
	c.Announcement = strings.TrimSpace(get(SettingAnnouncement))
	c.AppFeedback = safeURL(get(SettingAppFeedback))
	c.AppForum = safeURL(get(SettingAppForum))
	_ = json.Unmarshal([]byte(get(SettingDefaultSymbolics)), &c.DefaultSymbolics)
	c.EmailFilter = int(atoi64(get(SettingEmailFilter), 0))
	c.EmailRules = ParseEmailRules(get(SettingEmailFilterRules))
	c.SSOAvatar = truthy(get(SettingSSOAvatar))
	c.ShareSell = truthy(get(SettingShareSell))
	c.ShareCommission = atoi64(get(SettingShareCommission), 80)
	if c.ShareCommission < 0 {
		c.ShareCommission = 0
	}
	if c.ShareCommission > 100 {
		c.ShareCommission = 100
	}
	c.ShareAnonBuy = truthy(get(SettingShareAnonPurchase))
	c.BanBuffer = atoi64(get(SettingBanBuffer), 0)
	if c.BanBuffer < 0 {
		c.BanBuffer = 0
	}
	miscCfg = c
	return c
}

func safeURL(v string) string {
	v = strings.TrimSpace(v)
	l := strings.ToLower(v)
	if strings.HasPrefix(l, "https://") || strings.HasPrefix(l, "http://") {
		return v
	}
	return ""
}

// AnnouncementHash identifies the announcement version (re-shown when it changes).
func AnnouncementHash(a string) string {
	if a == "" {
		return ""
	}
	var h uint64 = 1469598103934665603
	for i := 0; i < len(a); i++ {
		h ^= uint64(a[i])
		h *= 1099511628211
	}
	return strconv.FormatUint(h, 36)
}

// ---------- email domain filter ----------

// ParseEmailRules splits "a.com, @b.com,*.c.com" into normalized domains.
func ParseEmailRules(v string) []string {
	out := []string{}
	for _, r := range strings.FieldsFunc(v, func(r rune) bool { return r == ',' || r == '，' || r == '\n' || r == ' ' || r == ';' }) {
		r = strings.ToLower(strings.TrimSpace(r))
		r = strings.TrimPrefix(strings.TrimPrefix(r, "*."), "@")
		r = strings.TrimPrefix(r, ".")
		if r != "" {
			out = append(out, r)
		}
	}
	return out
}

// EmailDomainMatch reports whether the email's domain is one of the rules or a
// sub-domain of one.
func EmailDomainMatch(email string, rules []string) bool {
	at := strings.LastIndex(email, "@")
	if at < 0 {
		return false
	}
	d := strings.ToLower(strings.TrimSpace(email[at+1:]))
	for _, r := range rules {
		if d == r || strings.HasSuffix(d, "."+r) {
			return true
		}
	}
	return false
}

// EmailAllowed applies the sign-up email domain filter (whitelist / blacklist).
// SSO sign-ups do not call it (they are exempt, as in Cloudreve Pro).
func EmailAllowed(ctx context.Context, email string) bool {
	c := LoadMisc(ctx)
	switch c.EmailFilter {
	case 1:
		return len(c.EmailRules) == 0 || EmailDomainMatch(email, c.EmailRules)
	case 2:
		return !EmailDomainMatch(email, c.EmailRules)
	}
	return true
}

// ---------- paid shares ----------

var (
	priceMu   sync.RWMutex
	prices    = map[int]int64{}
	boughtMu  sync.Mutex
	bought    = map[string]bool{} // "s:<share>:u:<uid>" / "s:<share>:t:<ticket>"
	errNoRows = sql.ErrNoRows
)

func initBatchFTables(ctx context.Context, pk string) error {
	stmts := []string{
		`CREATE TABLE IF NOT EXISTS sora_share_prices (
			share_id BIGINT NOT NULL PRIMARY KEY,
			price BIGINT NOT NULL
		)`,
		fmt.Sprintf(`CREATE TABLE IF NOT EXISTS sora_share_purchases (
			id %s,
			share_id BIGINT NOT NULL,
			user_id BIGINT NOT NULL DEFAULT 0,
			ticket VARCHAR(64) NOT NULL DEFAULT '',
			price BIGINT NOT NULL DEFAULT 0,
			trade_no VARCHAR(64) NOT NULL DEFAULT '',
			created_at BIGINT NOT NULL
		)`, pk),
		`CREATE TABLE IF NOT EXISTS sora_overquota (
			user_id BIGINT NOT NULL PRIMARY KEY,
			since_at BIGINT NOT NULL,
			notified_at BIGINT NOT NULL DEFAULT 0,
			banned_at BIGINT NOT NULL DEFAULT 0
		)`,
	}
	for _, q := range stmts {
		if _, err := exec(ctx, q); err != nil {
			return fmt.Errorf("sora: create batch F table: %w", err)
		}
	}
	if s.dialect != "mysql" {
		for _, q := range []string{
			`CREATE INDEX IF NOT EXISTS idx_sora_share_purchases_user ON sora_share_purchases (share_id, user_id)`,
			`CREATE INDEX IF NOT EXISTS idx_sora_share_purchases_ticket ON sora_share_purchases (ticket)`,
		} {
			if _, err := exec(ctx, q); err != nil {
				return fmt.Errorf("sora: create index: %w", err)
			}
		}
	}
	rows, err := query(ctx, `SELECT share_id, price FROM sora_share_prices`)
	if err != nil {
		return err
	}
	defer rows.Close()
	m := map[int]int64{}
	for rows.Next() {
		var id int
		var p int64
		if rows.Scan(&id, &p) == nil && p > 0 {
			m[id] = p
		}
	}
	priceMu.Lock()
	prices = m
	priceMu.Unlock()
	return rows.Err()
}

// SharePrice returns the cash price of a share in the smallest currency unit
// (0 = free). Memory only.
func SharePrice(shareID int) int64 {
	priceMu.RLock()
	defer priceMu.RUnlock()
	return prices[shareID]
}

// SetSharePrice sets (price > 0) or clears the price of a share.
func SetSharePrice(ctx context.Context, shareID int, price int64) error {
	if price < 0 {
		price = 0
	}
	var err error
	if price == 0 {
		_, err = exec(ctx, `DELETE FROM sora_share_prices WHERE share_id = ?`, shareID)
	} else {
		err = withTx(ctx, func(t txq) error {
			if _, err := t.exec(ctx, `DELETE FROM sora_share_prices WHERE share_id = ?`, shareID); err != nil {
				return err
			}
			_, err := t.exec(ctx, `INSERT INTO sora_share_prices (share_id, price) VALUES (?, ?)`, shareID, price)
			return err
		})
	}
	if err != nil {
		return err
	}
	priceMu.Lock()
	if price == 0 {
		delete(prices, shareID)
	} else {
		prices[shareID] = price
	}
	priceMu.Unlock()
	return nil
}

// ForgetShare drops price / purchases of a deleted share.
func ForgetShare(ctx context.Context, shareID int) {
	_, _ = exec(ctx, `DELETE FROM sora_share_prices WHERE share_id = ?`, shareID)
	priceMu.Lock()
	delete(prices, shareID)
	priceMu.Unlock()
}

// TicketsFromContext returns the purchase tickets sent in X-Cr-Purchase-Ticket.
func TicketsFromContext(ctx context.Context) []string {
	meta, _ := ctx.Value(ReqMetaCtx{}).(ReqMeta)
	return meta.Tickets
}

// ParseTickets splits the header value (comma separated, at most 50).
func ParseTickets(v string) []string {
	out := []string{}
	for _, t := range strings.Split(v, ",") {
		t = strings.TrimSpace(t)
		if len(t) >= 16 && len(t) <= 64 {
			out = append(out, t)
		}
		if len(out) >= 50 {
			break
		}
	}
	return out
}

// SharePurchased reports whether the viewer (uid > 0) or one of the tickets
// unlocked the share. Positive answers are cached in memory.
func SharePurchased(ctx context.Context, shareID, uid int, tickets []string) bool {
	keys := []string{}
	if uid > 0 {
		keys = append(keys, fmt.Sprintf("s:%d:u:%d", shareID, uid))
	}
	for _, t := range tickets {
		keys = append(keys, fmt.Sprintf("s:%d:t:%s", shareID, t))
	}
	boughtMu.Lock()
	for _, k := range keys {
		if bought[k] {
			boughtMu.Unlock()
			return true
		}
	}
	boughtMu.Unlock()
	var n int
	if uid > 0 {
		if queryRow(ctx, `SELECT COUNT(*) FROM sora_share_purchases WHERE share_id = ? AND user_id = ?`, shareID, uid).Scan(&n) == nil && n > 0 {
			markBought(fmt.Sprintf("s:%d:u:%d", shareID, uid))
			return true
		}
	}
	for _, t := range tickets {
		if queryRow(ctx, `SELECT COUNT(*) FROM sora_share_purchases WHERE share_id = ? AND ticket = ?`, shareID, t).Scan(&n) == nil && n > 0 {
			markBought(fmt.Sprintf("s:%d:t:%s", shareID, t))
			return true
		}
	}
	return false
}

func markBought(k string) {
	boughtMu.Lock()
	if len(bought) > 100000 {
		bought = map[string]bool{}
	}
	bought[k] = true
	boughtMu.Unlock()
}

// ShareGate decides whether a viewer may open a share. privileged covers the
// owner, administrators and groups with "无需购买分享链接". Prices are enforced
// only while value-added services are enabled (nobody could buy otherwise).
func ShareGate(ctx context.Context, shareID, viewerID int, privileged bool) (price int64, ok bool) {
	price = SharePrice(shareID)
	if price <= 0 || privileged {
		return price, true
	}
	if !LoadVasConfig(ctx).Enabled {
		return price, true
	}
	return price, SharePurchased(ctx, shareID, viewerID, TicketsFromContext(ctx))
}

func newTicket() string {
	b := make([]byte, 16)
	_, _ = rand.Read(b)
	return hex.EncodeToString(b)
}

// ShareOrderArgs describes a paid-share purchase.
type ShareOrderArgs struct {
	ShareID   int
	ShareHash string
	OwnerID   int
	Name      string
	Price     int64 // cash, smallest currency unit
	BuyerID   int   // 0 = anonymous
	Method    string
}

// ShareIncome is what the sharer earns for one sale: floor(price × commission% /
// points price), in whole points. 0 when points have no price.
func ShareIncome(c *VasConfig, m *MiscConfig, price int64) int64 {
	if price <= 0 || c.PointsPrice <= 0 || m.ShareCommission <= 0 {
		return 0
	}
	return price * m.ShareCommission / (100 * c.PointsPrice)
}

// NewShareOrder prepares an order for unlocking a share (cash only, batch G).
// The sharer's income is frozen into the snapshot so the fulfilment never reads
// settings inside its transaction.
func NewShareOrder(c *VasConfig, m *MiscConfig, a ShareOrderArgs) (*Order, string, error) {
	if a.Price <= 0 {
		return nil, "", ErrShareNotForSale
	}
	if a.Method == MethodPoints {
		return nil, "", ErrShareCashOnly
	}
	ticket := ""
	if a.BuyerID == 0 {
		ticket = newTicket()
	}
	p := Product{ID: "share:" + a.ShareHash, Type: KindShare, Name: a.Name, Price: a.Price, ShareID: a.ShareID, OwnerID: a.OwnerID,
		Income: ShareIncome(c, m, a.Price), Ticket: ticket}
	o := &Order{UserID: a.BuyerID, Qty: 1, Method: a.Method, ProductID: p.ID, TradeNo: newTradeNo(), Status: OrderPending, Kind: KindShare}
	o.Name = trunc("分享："+a.Name, 255)
	raw, _ := json.Marshal(p)
	o.Product = raw
	o.Currency, o.UnitPrice = c.CurrencyCode, a.Price
	o.Amount = o.UnitPrice
	return o, ticket, nil
}

// fulfilShare runs inside the order transaction.
func (t txq) fulfilShare(ctx context.Context, o *Order, r *FulfilResult) error {
	p := o.ProductSnapshot()
	if p.ShareID <= 0 {
		return fmt.Errorf("invalid share product")
	}
	paid := p.Price
	if paid == 0 {
		paid = p.Points // batch F orders (points price)
	}
	if _, err := t.exec(ctx, `INSERT INTO sora_share_purchases (share_id, user_id, ticket, price, trade_no, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
		p.ShareID, o.UserID, p.Ticket, paid, o.TradeNo, time.Now().Unix()); err != nil {
		return err
	}
	if p.Income > 0 && p.OwnerID > 0 && p.OwnerID != o.UserID {
		if _, err := t.addPoints(ctx, p.OwnerID, p.Income, "share_income", o.TradeNo, false); err != nil {
			return err
		}
	}
	r.ShareID, r.OwnerID, r.Income = p.ShareID, p.OwnerID, p.Income
	return nil
}

// OrderTicket returns the anonymous ticket of a share order.
func (o *Order) OrderTicket() string {
	if o.Kind != KindShare {
		return ""
	}
	return o.ProductSnapshot().Ticket
}

// ---------- over-quota freeze ----------

// UserMailer sends Sora notification mails; set by the controllers package
// (sora cannot import the email/dependency packages).
var OveruseNotifier func(ctx context.Context, uid int, used, capacity int64, deadline time.Time)

// QuotaCheck freezes users that stay over quota longer than the ban buffer and
// unfreezes users it froze once they are back under quota.
func QuotaCheck(ctx context.Context) {
	if s.db == nil {
		return
	}
	buffer := LoadMisc(ctx).BanBuffer
	now := time.Now().Unix()
	type st struct {
		since, notified, banned int64
	}
	tracked := map[int]st{}
	if rows, err := query(ctx, `SELECT user_id, since_at, notified_at, banned_at FROM sora_overquota`); err == nil {
		for rows.Next() {
			var uid int
			var x st
			if rows.Scan(&uid, &x.since, &x.notified, &x.banned) == nil {
				tracked[uid] = x
			}
		}
		rows.Close()
	}
	type urow struct {
		id           int
		storage, max int64
		status       string
		groupID      int
	}
	users := map[int]urow{}
	rows, err := query(ctx, `SELECT u.id, u.storage, u.status, u.group_users, g.max_storage FROM users u JOIN groups g ON g.id = u.group_users
		WHERE u.deleted_at IS NULL AND u.status IN ('active', 'sys_banned')`)
	if err != nil {
		return
	}
	for rows.Next() {
		var r urow
		if rows.Scan(&r.id, &r.storage, &r.status, &r.groupID, &r.max) == nil {
			users[r.id] = r
		}
	}
	rows.Close()
	for uid, x := range tracked {
		u, ok := users[uid]
		if !ok {
			_, _ = exec(ctx, `DELETE FROM sora_overquota WHERE user_id = ?`, uid)
			continue
		}
		over := u.groupID != AdminGroupID && u.storage > u.max+BonusBytes(uid)+PackBytes(uid)
		if over && buffer > 0 {
			continue
		}
		// Back under quota (or the feature was turned off): unfreeze what we froze.
		if x.banned > 0 && u.status == "sys_banned" {
			if _, err := exec(ctx, `UPDATE users SET status = 'active' WHERE id = ? AND status = 'sys_banned'`, uid); err == nil {
				Record(ctx, AuditUserUnfrozen, uid, "", map[string]any{"reason": "back under quota"})
			}
		}
		_, _ = exec(ctx, `DELETE FROM sora_overquota WHERE user_id = ?`, uid)
		delete(tracked, uid)
	}
	if buffer == 0 {
		return
	}
	for uid, u := range users {
		if u.groupID == AdminGroupID || u.status != "active" {
			continue
		}
		capacity := u.max + BonusBytes(uid) + PackBytes(uid)
		if u.storage <= capacity {
			continue
		}
		x, ok := tracked[uid]
		if !ok {
			if _, err := exec(ctx, `INSERT INTO sora_overquota (user_id, since_at, notified_at, banned_at) VALUES (?, ?, ?, 0)`, uid, now, now); err == nil {
				if OveruseNotifier != nil {
					OveruseNotifier(ctx, uid, u.storage, capacity, time.Unix(now+buffer, 0))
				}
			}
			continue
		}
		if x.banned == 0 && now-x.since >= buffer {
			if _, err := exec(ctx, `UPDATE users SET status = 'sys_banned' WHERE id = ? AND status = 'active'`, uid); err == nil {
				_, _ = exec(ctx, `UPDATE sora_overquota SET banned_at = ? WHERE user_id = ?`, now, uid)
				Record(ctx, AuditUserFrozen, uid, "", map[string]any{"storage": u.storage, "capacity": capacity, "since": x.since})
			}
		}
	}
}

// OverQuotaSince returns when the user went over quota (0 = not tracked).
func OverQuotaSince(ctx context.Context, uid int) (since, banned int64) {
	if err := queryRow(ctx, `SELECT since_at, banned_at FROM sora_overquota WHERE user_id = ?`, uid).Scan(&since, &banned); err != nil {
		return 0, 0
	}
	return
}

// ForgetBatchFUser removes rows of a deleted user.
func ForgetBatchFUser(ctx context.Context, uid int) {
	_, _ = exec(ctx, `DELETE FROM sora_overquota WHERE user_id = ?`, uid)
}

var _ = errNoRows
