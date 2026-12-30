package sora

// 空盒 Sora: 增值服务 (VAS) — points (积分), storage packs (容量包), group
// subscriptions (用户组), redeem codes (兑换码) and orders (订单). Data lives in
// plain SQL tables next to the other Sora tables; time columns are unix seconds.
// Everything that changes balances runs in one raw SQL transaction that only
// uses the tx handle (sqlite runs with a single connection).

import (
	"context"
	"crypto/rand"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"math/big"
	"os"
	"strconv"
	"strings"
	"sync"
	"time"
)

const (
	SettingVasEnabled        = "sora_vas_enabled"
	SettingVasShopNav        = "sora_vas_shop_nav"
	SettingVasCurrencyCode   = "sora_vas_currency_code"
	SettingVasCurrencySymbol = "sora_vas_currency_symbol"
	SettingVasCurrencyUnit   = "sora_vas_currency_unit"
	SettingVasPointsName     = "sora_vas_points_name"
	SettingVasPointsPrice    = "sora_vas_points_price"
	SettingVasSignupPoints   = "sora_vas_signup_points"
	SettingVasCheckinPoints  = "sora_vas_checkin_points"
	SettingVasCheckinStorage = "sora_vas_checkin_storage"
	SettingVasProducts       = "sora_vas_products"
	SettingVasEPay           = "sora_vas_epay"
	SettingVasOrderTTL       = "sora_vas_order_ttl"

	// Audit types, official Cloudreve numbering.
	AuditPaymentCreated   = 34
	AuditPointsChange     = 35
	AuditPaymentPaid      = 36
	AuditPaymentFulfilled = 37
	AuditFulfillFailed    = 38
	AuditStorageAdded     = 39
	AuditGroupChanged     = 40
	AuditRedeemGiftCode   = 54

	OrderPending   = 0
	OrderPaid      = 1
	OrderFailed    = 2
	OrderCancelled = 3

	KindStorage = "storage"
	KindGroup   = "group"
	KindPoints  = "points"

	MethodPoints = "points"
	MethodRedeem = "redeem"
	MethodAdmin  = "admin"

	CurrencyPoints = "POINTS"
	// PointsProductID is the virtual product for buying points by quantity.
	PointsProductID = "points"
	// AdminGroupID is never given away or replaced by a subscription.
	AdminGroupID = 1
)

var (
	ErrVasDisabled       = errors.New("value-added services are disabled")
	ErrProductNotFound   = errors.New("product not found")
	ErrInsufficientPoint = errors.New("insufficient points")
	ErrOrderNotFound     = errors.New("order not found")
	ErrCodeInvalid       = errors.New("redeem code is invalid")
	ErrCodeUsed          = errors.New("redeem code has been used up")
	ErrCodeRedeemed      = errors.New("you have already redeemed this code")
	ErrCodeExpired       = errors.New("redeem code has expired")
	ErrAdminGroup        = errors.New("administrators cannot buy user groups")
	ErrGroupNotFound     = errors.New("user group not found")
)

func init() {
	for k, v := range map[string]string{
		SettingVasEnabled:        "0",
		SettingVasShopNav:        "1",
		SettingVasCurrencyCode:   "CNY",
		SettingVasCurrencySymbol: "¥",
		SettingVasCurrencyUnit:   "100",
		SettingVasPointsName:     "积分",
		SettingVasPointsPrice:    "1",
		SettingVasSignupPoints:   "0",
		SettingVasCheckinPoints:  "0",
		SettingVasCheckinStorage: "1",
		SettingVasProducts:       "[]",
		SettingVasEPay:           `{"enabled":false,"name":"","api_url":"","pid":"","key":"","methods":["alipay","wxpay"],"mode":"submit"}`,
		SettingVasOrderTTL:       "30",
	} {
		DefaultSettings[k] = v
	}
}

// ---------- config ----------

type Product struct {
	ID        string   `json:"id"`
	Type      string   `json:"type"` // storage | group
	Name      string   `json:"name"`
	Des       []string `json:"des,omitempty"`
	Chip      string   `json:"chip,omitempty"`
	Highlight bool     `json:"highlight,omitempty"`
	Price     int64    `json:"price"`            // minimum currency unit, 0 = cannot pay with money
	Points    int64    `json:"points,omitempty"` // price in points, 0 = cannot pay with points
	Size      int64    `json:"size,omitempty"`   // storage pack bytes
	Days      int      `json:"days"`             // validity / membership duration per unit
	GroupID   int      `json:"group_id,omitempty"`
	Disabled  bool     `json:"disabled,omitempty"`
	// 空盒 Sora batch F: paid share snapshot (type "share").
	ShareID int    `json:"share_id,omitempty"`
	OwnerID int    `json:"owner_id,omitempty"`
	Income  int64  `json:"income,omitempty"` // points credited to the sharer
	Ticket  string `json:"ticket,omitempty"` // anonymous purchase ticket
}

type EPayConfig struct {
	Enabled bool     `json:"enabled"`
	Name    string   `json:"name"`
	APIURL  string   `json:"api_url"`
	PID     string   `json:"pid"`
	Key     string   `json:"key"`
	Methods []string `json:"methods"`
	Mode    string   `json:"mode"` // submit | mapi
}

func (e EPayConfig) Usable() bool {
	return e.Enabled && strings.TrimSpace(e.APIURL) != "" && strings.TrimSpace(e.PID) != "" && e.Key != "" && len(e.Methods) > 0
}

func (e EPayConfig) HasMethod(m string) bool {
	for _, x := range e.Methods {
		if x == m {
			return true
		}
	}
	return false
}

type VasConfig struct {
	Enabled        bool
	ShopNav        bool
	CurrencyCode   string
	CurrencySymbol string
	CurrencyUnit   int64
	PointsName     string
	PointsPrice    int64
	SignupPoints   int64
	CheckinPoints  int64
	CheckinStorage bool
	Products       []Product
	EPay           EPayConfig
	OrderTTL       time.Duration
	loaded         time.Time
}

func (c *VasConfig) Product(id string) (Product, bool) {
	for _, p := range c.Products {
		if p.ID == id && !p.Disabled {
			return p, true
		}
	}
	return Product{}, false
}

var (
	vasMu  sync.Mutex
	vasCfg *VasConfig
)

func reloadVas() {
	vasMu.Lock()
	vasCfg = nil
	vasMu.Unlock()
	reloadMisc() // 空盒 Sora batch F
	reloadAbout()
}

func atoi64(v string, def int64) int64 {
	n, err := strconv.ParseInt(strings.TrimSpace(v), 10, 64)
	if err != nil {
		return def
	}
	return n
}

func truthy(v string) bool { v = strings.TrimSpace(v); return v == "1" || strings.EqualFold(v, "true") }

// LoadVasConfig reads VAS settings (cached 15s). Never call it inside an open
// write transaction on sqlite.
func LoadVasConfig(ctx context.Context) *VasConfig {
	vasMu.Lock()
	defer vasMu.Unlock()
	if vasCfg != nil && time.Since(vasCfg.loaded) < 15*time.Second {
		return vasCfg
	}
	names := []string{SettingVasEnabled, SettingVasShopNav, SettingVasCurrencyCode, SettingVasCurrencySymbol, SettingVasCurrencyUnit,
		SettingVasPointsName, SettingVasPointsPrice, SettingVasSignupPoints, SettingVasCheckinPoints, SettingVasCheckinStorage,
		SettingVasProducts, SettingVasEPay, SettingVasOrderTTL}
	vals := readSettings(ctx, names...)
	get := func(k string) string {
		if v, ok := vals[k]; ok {
			return v
		}
		return DefaultSettings[k]
	}
	c := &VasConfig{loaded: time.Now()}
	c.Enabled = truthy(get(SettingVasEnabled))
	c.ShopNav = truthy(get(SettingVasShopNav))
	c.CurrencyCode = strings.ToUpper(strings.TrimSpace(get(SettingVasCurrencyCode)))
	if c.CurrencyCode == "" {
		c.CurrencyCode = "CNY"
	}
	c.CurrencySymbol = get(SettingVasCurrencySymbol)
	c.CurrencyUnit = atoi64(get(SettingVasCurrencyUnit), 100)
	if c.CurrencyUnit <= 0 {
		c.CurrencyUnit = 100
	}
	c.PointsName = strings.TrimSpace(get(SettingVasPointsName))
	if c.PointsName == "" {
		c.PointsName = "积分"
	}
	c.PointsPrice = atoi64(get(SettingVasPointsPrice), 0)
	c.SignupPoints = atoi64(get(SettingVasSignupPoints), 0)
	c.CheckinPoints = atoi64(get(SettingVasCheckinPoints), 0)
	c.CheckinStorage = get(SettingVasCheckinStorage) != "0"
	_ = json.Unmarshal([]byte(get(SettingVasProducts)), &c.Products)
	_ = json.Unmarshal([]byte(get(SettingVasEPay)), &c.EPay)
	if c.EPay.Mode != "mapi" {
		c.EPay.Mode = "submit"
	}
	ttl := atoi64(get(SettingVasOrderTTL), 30)
	if ttl < 5 {
		ttl = 5
	}
	c.OrderTTL = time.Duration(ttl) * time.Minute
	vasCfg = c
	return c
}

// FormatMoney renders an amount in minimum units, e.g. 1250 → "12.50".
func FormatMoney(amount, unit int64) string {
	if unit <= 1 {
		return strconv.FormatInt(amount, 10)
	}
	digits := len(strconv.FormatInt(unit-1, 10))
	neg := amount < 0
	if neg {
		amount = -amount
	}
	s := fmt.Sprintf("%d.%0*d", amount/unit, digits, amount%unit)
	if neg {
		s = "-" + s
	}
	return s
}

// ParseMoney converts a decimal string like "12.50" to minimum units.
func ParseMoney(v string, unit int64) (int64, bool) {
	r, ok := new(big.Rat).SetString(strings.TrimSpace(v))
	if !ok {
		return 0, false
	}
	r.Mul(r, new(big.Rat).SetInt64(unit))
	if !r.IsInt() {
		return 0, false
	}
	return r.Num().Int64(), true
}

// ---------- tables ----------

func initVasTables(ctx context.Context, pk, text string) error {
	stmts := []string{
		fmt.Sprintf(`CREATE TABLE IF NOT EXISTS sora_vas_orders (
			id %s,
			trade_no VARCHAR(40) NOT NULL UNIQUE,
			user_id BIGINT NOT NULL,
			kind VARCHAR(16) NOT NULL,
			product_id VARCHAR(64) NOT NULL DEFAULT '',
			name VARCHAR(255) NOT NULL DEFAULT '',
			qty BIGINT NOT NULL DEFAULT 1,
			method VARCHAR(16) NOT NULL DEFAULT '',
			currency VARCHAR(8) NOT NULL DEFAULT '',
			unit_price BIGINT NOT NULL DEFAULT 0,
			amount BIGINT NOT NULL DEFAULT 0,
			status INTEGER NOT NULL DEFAULT 0,
			provider_trade_no VARCHAR(64) NOT NULL DEFAULT '',
			product %s,
			error VARCHAR(255) NOT NULL DEFAULT '',
			created_at BIGINT NOT NULL,
			paid_at BIGINT NOT NULL DEFAULT 0,
			updated_at BIGINT NOT NULL DEFAULT 0
		)`, pk, text),
		`CREATE TABLE IF NOT EXISTS sora_vas_points (
			user_id BIGINT NOT NULL PRIMARY KEY,
			balance BIGINT NOT NULL DEFAULT 0
		)`,
		fmt.Sprintf(`CREATE TABLE IF NOT EXISTS sora_vas_points_log (
			id %s,
			user_id BIGINT NOT NULL,
			delta BIGINT NOT NULL,
			balance BIGINT NOT NULL,
			reason VARCHAR(32) NOT NULL DEFAULT '',
			ref VARCHAR(255) NOT NULL DEFAULT '',
			created_at BIGINT NOT NULL
		)`, pk),
		fmt.Sprintf(`CREATE TABLE IF NOT EXISTS sora_vas_packs (
			id %s,
			user_id BIGINT NOT NULL,
			order_id BIGINT NOT NULL DEFAULT 0,
			name VARCHAR(255) NOT NULL DEFAULT '',
			size BIGINT NOT NULL,
			created_at BIGINT NOT NULL,
			expires_at BIGINT NOT NULL
		)`, pk),
		`CREATE TABLE IF NOT EXISTS sora_vas_group_subs (
			user_id BIGINT NOT NULL PRIMARY KEY,
			group_id BIGINT NOT NULL,
			prev_group_id BIGINT NOT NULL,
			order_id BIGINT NOT NULL DEFAULT 0,
			created_at BIGINT NOT NULL,
			expires_at BIGINT NOT NULL
		)`,
		fmt.Sprintf(`CREATE TABLE IF NOT EXISTS sora_vas_codes (
			id %s,
			code VARCHAR(64) NOT NULL UNIQUE,
			kind VARCHAR(16) NOT NULL,
			product_id VARCHAR(64) NOT NULL DEFAULT '',
			name VARCHAR(255) NOT NULL DEFAULT '',
			qty BIGINT NOT NULL DEFAULT 1,
			max_uses BIGINT NOT NULL DEFAULT 1,
			used BIGINT NOT NULL DEFAULT 0,
			note VARCHAR(255) NOT NULL DEFAULT '',
			created_at BIGINT NOT NULL,
			expires_at BIGINT NOT NULL DEFAULT 0
		)`, pk),
		fmt.Sprintf(`CREATE TABLE IF NOT EXISTS sora_vas_code_uses (
			id %s,
			code_id BIGINT NOT NULL,
			user_id BIGINT NOT NULL,
			order_id BIGINT NOT NULL DEFAULT 0,
			created_at BIGINT NOT NULL,
			UNIQUE (code_id, user_id)
		)`, pk),
	}
	for _, q := range stmts {
		if _, err := exec(ctx, q); err != nil {
			return fmt.Errorf("sora: create vas table: %w", err)
		}
	}
	if s.dialect != "mysql" {
		for _, q := range []string{
			`CREATE INDEX IF NOT EXISTS idx_sora_vas_orders_user ON sora_vas_orders (user_id)`,
			`CREATE INDEX IF NOT EXISTS idx_sora_vas_points_log_user ON sora_vas_points_log (user_id)`,
			`CREATE INDEX IF NOT EXISTS idx_sora_vas_packs_user ON sora_vas_packs (user_id)`,
		} {
			if _, err := exec(ctx, q); err != nil {
				return fmt.Errorf("sora: create vas index: %w", err)
			}
		}
	}
	return refreshAllPacks(ctx)
}

// ---------- storage pack cache ----------

var (
	packMu sync.RWMutex
	packs  = map[int]int64{}
)

// PackBytes returns the active storage pack total of a user (from memory, safe
// to call inside other DB transactions).
func PackBytes(uid int) int64 {
	packMu.RLock()
	defer packMu.RUnlock()
	return packs[uid]
}

func refreshAllPacks(ctx context.Context) error {
	rows, err := query(ctx, `SELECT user_id, SUM(size) FROM sora_vas_packs WHERE expires_at > ? GROUP BY user_id`, time.Now().Unix())
	if err != nil {
		return fmt.Errorf("sora: load packs: %w", err)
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
	packMu.Lock()
	packs = m
	packMu.Unlock()
	return rows.Err()
}

func refreshUserPacks(ctx context.Context, uid int) {
	var sum sql.NullInt64
	if err := queryRow(ctx, `SELECT SUM(size) FROM sora_vas_packs WHERE user_id = ? AND expires_at > ?`, uid, time.Now().Unix()).Scan(&sum); err != nil {
		return
	}
	packMu.Lock()
	if sum.Int64 > 0 {
		packs[uid] = sum.Int64
	} else {
		delete(packs, uid)
	}
	packMu.Unlock()
}

// ---------- tx helpers ----------

type txq struct{ tx *sql.Tx }

func (t txq) exec(ctx context.Context, q string, args ...any) (sql.Result, error) {
	return t.tx.ExecContext(ctx, rebind(q), args...)
}
func (t txq) row(ctx context.Context, q string, args ...any) *sql.Row {
	return t.tx.QueryRowContext(ctx, rebind(q), args...)
}

func withTx(ctx context.Context, fn func(t txq) error) error {
	if s.db == nil {
		return ErrNotReady
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	if err := fn(txq{tx}); err != nil {
		_ = tx.Rollback()
		return err
	}
	return tx.Commit()
}

// ---------- points ----------

type PointsLog struct {
	ID        int64  `json:"id"`
	Delta     int64  `json:"delta"`
	Balance   int64  `json:"balance"`
	Reason    string `json:"reason"`
	Ref       string `json:"ref"`
	CreatedAt int64  `json:"created_at"`
}

func (t txq) addPoints(ctx context.Context, uid int, delta int64, reason, ref string, allowNegative bool) (int64, error) {
	now := time.Now().Unix()
	var bal int64
	err := t.row(ctx, `SELECT balance FROM sora_vas_points WHERE user_id = ?`, uid).Scan(&bal)
	exists := err == nil
	if err != nil && !errors.Is(err, sql.ErrNoRows) {
		return 0, err
	}
	if bal+delta < 0 && !allowNegative {
		return bal, ErrInsufficientPoint
	}
	nb := bal + delta
	if nb < 0 {
		nb = 0
		delta = -bal
	}
	if exists {
		if _, err := t.exec(ctx, `UPDATE sora_vas_points SET balance = ? WHERE user_id = ? AND balance = ?`, nb, uid, bal); err != nil {
			return 0, err
		}
	} else if _, err := t.exec(ctx, `INSERT INTO sora_vas_points (user_id, balance) VALUES (?, ?)`, uid, nb); err != nil {
		return 0, err
	}
	if delta != 0 {
		if _, err := t.exec(ctx, `INSERT INTO sora_vas_points_log (user_id, delta, balance, reason, ref, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
			uid, delta, nb, trunc(reason, 32), trunc(ref, 255), now); err != nil {
			return 0, err
		}
	}
	return nb, nil
}

// AddPoints changes a user's balance. A negative delta below zero fails with
// ErrInsufficientPoint unless clamp is set (then the balance becomes 0).
func AddPoints(ctx context.Context, uid int, delta int64, reason, ref string, clamp bool) (int64, error) {
	var nb int64
	err := withTx(ctx, func(t txq) error {
		var err error
		nb, err = t.addPoints(ctx, uid, delta, reason, ref, clamp)
		return err
	})
	if err == nil && delta != 0 {
		Record(ctx, AuditPointsChange, uid, reason, map[string]any{"points_change": delta, "balance": nb, "reason": reason, "ref": ref})
	}
	return nb, err
}

func Points(ctx context.Context, uid int) int64 {
	var bal int64
	_ = queryRow(ctx, `SELECT balance FROM sora_vas_points WHERE user_id = ?`, uid).Scan(&bal)
	return bal
}

func ListPointsLog(ctx context.Context, uid, page, pageSize int) ([]PointsLog, int, error) {
	page, pageSize = pager(page, pageSize)
	var total int
	if err := queryRow(ctx, `SELECT COUNT(*) FROM sora_vas_points_log WHERE user_id = ?`, uid).Scan(&total); err != nil {
		return nil, 0, err
	}
	rows, err := query(ctx, `SELECT id, delta, balance, reason, ref, created_at FROM sora_vas_points_log WHERE user_id = ? ORDER BY id DESC LIMIT ? OFFSET ?`,
		uid, pageSize, (page-1)*pageSize)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()
	res := []PointsLog{}
	for rows.Next() {
		var l PointsLog
		if err := rows.Scan(&l.ID, &l.Delta, &l.Balance, &l.Reason, &l.Ref, &l.CreatedAt); err != nil {
			return nil, 0, err
		}
		res = append(res, l)
	}
	return res, total, rows.Err()
}

func pager(page, pageSize int) (int, int) {
	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 200 {
		pageSize = 20
	}
	return page, pageSize
}

// GrantSignupPoints gives the configured points to a new account.
func GrantSignupPoints(ctx context.Context, uid int) {
	if s.db == nil || uid <= 0 {
		return
	}
	c := LoadVasConfig(ctx)
	if !c.Enabled || c.SignupPoints <= 0 {
		return
	}
	_, _ = AddPoints(context.WithoutCancel(ctx), uid, c.SignupPoints, "signup", "", false)
}

// ---------- storage packs / group subscriptions ----------

type StoragePack struct {
	ID        int64  `json:"id"`
	UserID    int    `json:"user_id"`
	OrderID   int64  `json:"order_id"`
	Name      string `json:"name"`
	Size      int64  `json:"size"`
	CreatedAt int64  `json:"created_at"`
	ExpiresAt int64  `json:"expires_at"`
}

type GroupSub struct {
	UserID      int   `json:"user_id"`
	GroupID     int   `json:"group_id"`
	PrevGroupID int   `json:"prev_group_id"`
	OrderID     int64 `json:"order_id"`
	CreatedAt   int64 `json:"created_at"`
	ExpiresAt   int64 `json:"expires_at"`
}

func ActivePacks(ctx context.Context, uid int) ([]StoragePack, error) {
	rows, err := query(ctx, `SELECT id, user_id, order_id, name, size, created_at, expires_at FROM sora_vas_packs WHERE user_id = ? AND expires_at > ? ORDER BY expires_at`,
		uid, time.Now().Unix())
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	res := []StoragePack{}
	for rows.Next() {
		var p StoragePack
		if err := rows.Scan(&p.ID, &p.UserID, &p.OrderID, &p.Name, &p.Size, &p.CreatedAt, &p.ExpiresAt); err != nil {
			return nil, err
		}
		res = append(res, p)
	}
	return res, rows.Err()
}

func DeletePack(ctx context.Context, id int64) error {
	var uid int
	if err := queryRow(ctx, `SELECT user_id FROM sora_vas_packs WHERE id = ?`, id).Scan(&uid); err != nil {
		return err
	}
	if _, err := exec(ctx, `DELETE FROM sora_vas_packs WHERE id = ?`, id); err != nil {
		return err
	}
	refreshUserPacks(ctx, uid)
	return nil
}

func GetGroupSub(ctx context.Context, uid int) (*GroupSub, error) {
	g := &GroupSub{}
	err := queryRow(ctx, `SELECT user_id, group_id, prev_group_id, order_id, created_at, expires_at FROM sora_vas_group_subs WHERE user_id = ?`, uid).
		Scan(&g.UserID, &g.GroupID, &g.PrevGroupID, &g.OrderID, &g.CreatedAt, &g.ExpiresAt)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	return g, err
}

// EndGroupSub ends a subscription now and moves the user back to the group
// they had before, if they are still in the subscribed group.
func EndGroupSub(ctx context.Context, uid int, reason string) (bool, error) {
	var g *GroupSub
	err := withTx(ctx, func(t txq) error {
		g = &GroupSub{}
		err := t.row(ctx, `SELECT user_id, group_id, prev_group_id FROM sora_vas_group_subs WHERE user_id = ?`, uid).Scan(&g.UserID, &g.GroupID, &g.PrevGroupID)
		if errors.Is(err, sql.ErrNoRows) {
			g = nil
			return nil
		}
		if err != nil {
			return err
		}
		if _, err := t.exec(ctx, `UPDATE users SET group_users = ? WHERE id = ? AND group_users = ?`, g.PrevGroupID, uid, g.GroupID); err != nil {
			return err
		}
		_, err = t.exec(ctx, `DELETE FROM sora_vas_group_subs WHERE user_id = ?`, uid)
		return err
	})
	if err != nil || g == nil {
		return false, err
	}
	Record(ctx, AuditGroupChanged, uid, reason, map[string]any{"group_id_from": g.GroupID, "group_id": g.PrevGroupID, "reason": reason})
	return true, nil
}

// ---------- orders ----------

type Order struct {
	ID              int64           `json:"id"`
	TradeNo         string          `json:"trade_no"`
	UserID          int             `json:"user_id"`
	Kind            string          `json:"kind"`
	ProductID       string          `json:"product_id"`
	Name            string          `json:"name"`
	Qty             int64           `json:"qty"`
	Method          string          `json:"method"`
	Currency        string          `json:"currency"`
	UnitPrice       int64           `json:"unit_price"`
	Amount          int64           `json:"amount"`
	Status          int             `json:"status"`
	ProviderTradeNo string          `json:"provider_trade_no,omitempty"`
	Product         json.RawMessage `json:"product,omitempty"`
	Error           string          `json:"error,omitempty"`
	CreatedAt       int64           `json:"created_at"`
	PaidAt          int64           `json:"paid_at,omitempty"`
}

func (o *Order) ProductSnapshot() Product {
	var p Product
	_ = json.Unmarshal(o.Product, &p)
	return p
}

const orderCols = `id, trade_no, user_id, kind, product_id, name, qty, method, currency, unit_price, amount, status, provider_trade_no, product, error, created_at, paid_at`

func scanOrder(sc interface{ Scan(...any) error }) (*Order, error) {
	o := &Order{}
	var prod sql.NullString
	if err := sc.Scan(&o.ID, &o.TradeNo, &o.UserID, &o.Kind, &o.ProductID, &o.Name, &o.Qty, &o.Method, &o.Currency, &o.UnitPrice,
		&o.Amount, &o.Status, &o.ProviderTradeNo, &prod, &o.Error, &o.CreatedAt, &o.PaidAt); err != nil {
		return nil, err
	}
	if prod.String != "" {
		o.Product = json.RawMessage(prod.String)
	}
	return o, nil
}

func randDigits(n int) string {
	b := make([]byte, n)
	for i := range b {
		v, _ := rand.Int(rand.Reader, big.NewInt(10))
		b[i] = byte('0' + v.Int64())
	}
	return string(b)
}

func newTradeNo() string {
	return "SR" + time.Now().In(dayZone).Format("20060102150405") + randDigits(8)
}

// NewOrder prepares (but does not store) an order for a product.
func NewOrder(c *VasConfig, uid int, productID string, qty int64, method string) (*Order, error) {
	if qty < 1 {
		qty = 1
	}
	o := &Order{UserID: uid, Qty: qty, Method: method, ProductID: productID, TradeNo: newTradeNo(), Status: OrderPending}
	var p Product
	if productID == PointsProductID {
		if c.PointsPrice <= 0 {
			return nil, ErrProductNotFound
		}
		if qty > 10000000 {
			return nil, fmt.Errorf("quantity too large")
		}
		p = Product{ID: PointsProductID, Type: KindPoints, Name: c.PointsName, Price: c.PointsPrice}
		o.Name = fmt.Sprintf("%d %s", qty, c.PointsName)
	} else {
		var ok bool
		p, ok = c.Product(productID)
		if !ok || (p.Type != KindStorage && p.Type != KindGroup) {
			return nil, ErrProductNotFound
		}
		if qty > 120 {
			return nil, fmt.Errorf("quantity too large")
		}
		o.Name = p.Name
		if qty > 1 {
			o.Name = fmt.Sprintf("%s × %d", p.Name, qty)
		}
	}
	o.Kind = p.Type
	raw, _ := json.Marshal(p)
	o.Product = raw
	switch method {
	case MethodPoints:
		if p.Type == KindPoints || p.Points <= 0 {
			return nil, fmt.Errorf("this product cannot be paid with points")
		}
		o.Currency = CurrencyPoints
		o.UnitPrice = p.Points
	case MethodRedeem, MethodAdmin:
		o.Currency = ""
	default:
		if p.Price <= 0 {
			return nil, fmt.Errorf("this product cannot be paid with money")
		}
		o.Currency = c.CurrencyCode
		o.UnitPrice = p.Price
	}
	o.Amount = o.UnitPrice * qty
	return o, nil
}

func (t txq) insertOrder(ctx context.Context, o *Order) error {
	now := time.Now().Unix()
	if o.CreatedAt == 0 {
		o.CreatedAt = now
	}
	if _, err := t.exec(ctx, `INSERT INTO sora_vas_orders (trade_no, user_id, kind, product_id, name, qty, method, currency, unit_price, amount, status, provider_trade_no, product, error, created_at, paid_at, updated_at)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		o.TradeNo, o.UserID, o.Kind, o.ProductID, trunc(o.Name, 255), o.Qty, o.Method, o.Currency, o.UnitPrice, o.Amount, o.Status,
		o.ProviderTradeNo, string(o.Product), o.Error, o.CreatedAt, o.PaidAt, now); err != nil {
		return err
	}
	return t.row(ctx, `SELECT id FROM sora_vas_orders WHERE trade_no = ?`, o.TradeNo).Scan(&o.ID)
}

// CreatePendingOrder stores an order waiting for an external payment.
func CreatePendingOrder(ctx context.Context, o *Order) error {
	err := withTx(ctx, func(t txq) error { return t.insertOrder(ctx, o) })
	if err == nil {
		Record(ctx, AuditPaymentCreated, o.UserID, o.TradeNo, map[string]any{"payment_id": o.ID, "trade_no": o.TradeNo, "name": o.Name, "amount": o.Amount, "currency": o.Currency, "method": o.Method})
	}
	return err
}

// FulfilResult tells what an order delivered.
type FulfilResult struct {
	Kind       string `json:"kind"`
	Points     int64  `json:"points,omitempty"`
	StorageAdd int64  `json:"storage_size,omitempty"`
	GroupID    int    `json:"group_id,omitempty"`
	GroupFrom  int    `json:"group_id_from,omitempty"`
	ExpiresAt  int64  `json:"expire,omitempty"`
	ShareID    int    `json:"share_id,omitempty"`
	OwnerID    int    `json:"owner_id,omitempty"`
	Income     int64  `json:"income,omitempty"`
}

// fulfil delivers an order inside tx.
func (t txq) fulfil(ctx context.Context, o *Order) (*FulfilResult, error) {
	now := time.Now().Unix()
	p := o.ProductSnapshot()
	r := &FulfilResult{Kind: o.Kind}
	switch o.Kind {
	case KindPoints:
		if _, err := t.addPoints(ctx, o.UserID, o.Qty, "purchase", o.TradeNo, false); err != nil {
			return nil, err
		}
		r.Points = o.Qty
	case KindStorage:
		if p.Size <= 0 || p.Days <= 0 {
			return nil, fmt.Errorf("invalid storage product")
		}
		exp := now + int64(p.Days)*86400*o.Qty
		if _, err := t.exec(ctx, `INSERT INTO sora_vas_packs (user_id, order_id, name, size, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)`,
			o.UserID, o.ID, trunc(p.Name, 255), p.Size, now, exp); err != nil {
			return nil, err
		}
		r.StorageAdd, r.ExpiresAt = p.Size, exp
	case KindGroup:
		if p.GroupID <= 0 || p.Days <= 0 {
			return nil, fmt.Errorf("invalid group product")
		}
		var n int
		if err := t.row(ctx, `SELECT COUNT(*) FROM groups WHERE id = ?`, p.GroupID).Scan(&n); err != nil {
			return nil, err
		}
		if n == 0 || p.GroupID == AdminGroupID {
			return nil, ErrGroupNotFound
		}
		var cur int
		if err := t.row(ctx, `SELECT group_users FROM users WHERE id = ?`, o.UserID).Scan(&cur); err != nil {
			return nil, err
		}
		dur := int64(p.Days) * 86400 * o.Qty
		var sub GroupSub
		err := t.row(ctx, `SELECT group_id, prev_group_id, expires_at FROM sora_vas_group_subs WHERE user_id = ?`, o.UserID).Scan(&sub.GroupID, &sub.PrevGroupID, &sub.ExpiresAt)
		switch {
		case errors.Is(err, sql.ErrNoRows):
			if cur == AdminGroupID {
				return nil, ErrAdminGroup
			}
			r.ExpiresAt = now + dur
			if _, err := t.exec(ctx, `INSERT INTO sora_vas_group_subs (user_id, group_id, prev_group_id, order_id, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)`,
				o.UserID, p.GroupID, cur, o.ID, now, r.ExpiresAt); err != nil {
				return nil, err
			}
		case err != nil:
			return nil, err
		default:
			base := now
			if sub.GroupID == p.GroupID && cur == p.GroupID && sub.ExpiresAt > now {
				base = sub.ExpiresAt // renew the same membership
			}
			r.ExpiresAt = base + dur
			prev := sub.PrevGroupID
			if cur != sub.GroupID { // admin moved the user meanwhile: current group becomes the fallback
				if cur == AdminGroupID {
					return nil, ErrAdminGroup
				}
				prev = cur
			}
			if _, err := t.exec(ctx, `UPDATE sora_vas_group_subs SET group_id = ?, prev_group_id = ?, order_id = ?, expires_at = ? WHERE user_id = ?`,
				p.GroupID, prev, o.ID, r.ExpiresAt, o.UserID); err != nil {
				return nil, err
			}
		}
		if _, err := t.exec(ctx, `UPDATE users SET group_users = ? WHERE id = ?`, p.GroupID, o.UserID); err != nil {
			return nil, err
		}
		r.GroupID, r.GroupFrom = p.GroupID, cur
	case KindShare: // 空盒 Sora batch F: paid share
		if err := t.fulfilShare(ctx, o, r); err != nil {
			return nil, err
		}
	default:
		return nil, fmt.Errorf("unknown product type %q", o.Kind)
	}
	return r, nil
}

func (r *FulfilResult) audit(ctx context.Context, o *Order) {
	switch r.Kind {
	case KindPoints:
		Record(ctx, AuditPointsChange, o.UserID, o.TradeNo, map[string]any{"points_change": r.Points, "payment_id": o.ID, "reason": "purchase"})
	case KindStorage:
		Record(ctx, AuditStorageAdded, o.UserID, o.TradeNo, map[string]any{"payment_id": o.ID, "storage_size": r.StorageAdd, "expire": time.Unix(r.ExpiresAt, 0).Format(time.RFC3339)})
	case KindGroup:
		Record(ctx, AuditGroupChanged, o.UserID, o.TradeNo, map[string]any{"payment_id": o.ID, "group_id": r.GroupID, "group_id_from": r.GroupFrom, "expire": time.Unix(r.ExpiresAt, 0).Format(time.RFC3339)})
	case KindShare:
		Record(ctx, AuditSharePurchased, o.UserID, o.ProductID, map[string]any{"payment_id": o.ID, "share_id": r.ShareID, "owner_id": r.OwnerID, "income": r.Income})
		if r.Income > 0 && r.OwnerID > 0 {
			Record(ctx, AuditPointsChange, r.OwnerID, o.TradeNo, map[string]any{"points_change": r.Income, "payment_id": o.ID, "reason": "share_income"})
		}
	}
}

// PayWithPoints deducts points and delivers the order at once.
func PayWithPoints(ctx context.Context, o *Order) (*FulfilResult, error) {
	var r *FulfilResult
	o.Status, o.PaidAt = OrderPaid, time.Now().Unix()
	err := withTx(ctx, func(t txq) error {
		if err := t.insertOrder(ctx, o); err != nil {
			return err
		}
		if _, err := t.addPoints(ctx, o.UserID, -o.Amount, "pay", o.TradeNo, false); err != nil {
			return err
		}
		var err error
		r, err = t.fulfil(ctx, o)
		return err
	})
	if err != nil {
		return nil, err
	}
	afterFulfil(ctx, o, r)
	Record(ctx, AuditPointsChange, o.UserID, o.TradeNo, map[string]any{"points_change": -o.Amount, "payment_id": o.ID, "reason": "pay"})
	return r, nil
}

func afterFulfil(ctx context.Context, o *Order, r *FulfilResult) {
	if r != nil && r.Kind == KindStorage {
		refreshUserPacks(ctx, o.UserID)
	}
	Record(ctx, AuditPaymentPaid, o.UserID, o.TradeNo, map[string]any{"payment_id": o.ID, "trade_no": o.TradeNo, "amount": o.Amount, "currency": o.Currency, "method": o.Method})
	if r != nil {
		r.audit(ctx, o)
		Record(ctx, AuditPaymentFulfilled, o.UserID, o.TradeNo, map[string]any{"payment_id": o.ID, "sku": o.ProductID})
	}
}

// MarkPaid moves a pending / cancelled / failed order to paid and delivers it.
// newly is false when the order was already paid (idempotent notify replay).
func MarkPaid(ctx context.Context, tradeNo, providerTradeNo string) (o *Order, newly bool, err error) {
	o, err = GetOrder(ctx, tradeNo)
	if err != nil {
		return nil, false, err
	}
	if o.Status == OrderPaid {
		return o, false, nil
	}
	var r *FulfilResult
	now := time.Now().Unix()
	err = withTx(ctx, func(t txq) error {
		res, err := t.exec(ctx, `UPDATE sora_vas_orders SET status = ?, paid_at = ?, updated_at = ?, error = '', provider_trade_no = CASE WHEN ? <> '' THEN ? ELSE provider_trade_no END WHERE id = ? AND status <> ?`,
			OrderPaid, now, now, providerTradeNo, trunc(providerTradeNo, 64), o.ID, OrderPaid)
		if err != nil {
			return err
		}
		if n, _ := res.RowsAffected(); n == 0 {
			return errAlreadyPaid
		}
		r, err = t.fulfil(ctx, o)
		return err
	})
	if errors.Is(err, errAlreadyPaid) {
		o, _ = GetOrder(ctx, tradeNo)
		return o, false, nil
	}
	if err != nil {
		// Payment received but delivery failed: keep it visible for the admin.
		msg := trunc(err.Error(), 255)
		_, _ = exec(ctx, `UPDATE sora_vas_orders SET status = ?, error = ?, updated_at = ?, provider_trade_no = CASE WHEN ? <> '' THEN ? ELSE provider_trade_no END WHERE id = ? AND status <> ?`,
			OrderFailed, msg, now, providerTradeNo, trunc(providerTradeNo, 64), o.ID, OrderPaid)
		Record(ctx, AuditFulfillFailed, o.UserID, o.TradeNo, map[string]any{"payment_id": o.ID, "reason": msg})
		return o, false, err
	}
	o.Status, o.PaidAt = OrderPaid, now
	if providerTradeNo != "" {
		o.ProviderTradeNo = providerTradeNo
	}
	afterFulfil(ctx, o, r)
	return o, true, nil
}

var errAlreadyPaid = errors.New("already paid")

func GetOrder(ctx context.Context, tradeNo string) (*Order, error) {
	o, err := scanOrder(queryRow(ctx, `SELECT `+orderCols+` FROM sora_vas_orders WHERE trade_no = ?`, tradeNo))
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrOrderNotFound
	}
	return o, err
}

func GetOrderByID(ctx context.Context, id int64) (*Order, error) {
	o, err := scanOrder(queryRow(ctx, `SELECT `+orderCols+` FROM sora_vas_orders WHERE id = ?`, id))
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrOrderNotFound
	}
	return o, err
}

// CancelOrder cancels a pending order.
func CancelOrder(ctx context.Context, id int64) (bool, error) {
	r, err := exec(ctx, `UPDATE sora_vas_orders SET status = ?, updated_at = ? WHERE id = ? AND status = ?`, OrderCancelled, time.Now().Unix(), id, OrderPending)
	if err != nil {
		return false, err
	}
	n, _ := r.RowsAffected()
	return n > 0, nil
}

type OrderFilter struct {
	UserID  int
	Status  int // -1 = all
	Kind    string
	Method  string
	Keyword string
}

func ListOrders(ctx context.Context, f OrderFilter, page, pageSize int) ([]Order, int, error) {
	page, pageSize = pager(page, pageSize)
	conds, args := []string{"1=1"}, []any{}
	if f.UserID > 0 {
		conds, args = append(conds, "user_id = ?"), append(args, f.UserID)
	}
	if f.Status >= 0 {
		conds, args = append(conds, "status = ?"), append(args, f.Status)
	}
	if f.Kind != "" {
		conds, args = append(conds, "kind = ?"), append(args, f.Kind)
	}
	if f.Method != "" {
		conds, args = append(conds, "method = ?"), append(args, f.Method)
	}
	if k := strings.TrimSpace(f.Keyword); k != "" {
		like := "%" + strings.NewReplacer("%", "", "_", "").Replace(k) + "%"
		conds, args = append(conds, "(trade_no LIKE ? OR provider_trade_no LIKE ? OR name LIKE ?)"), append(args, like, like, like)
	}
	where := strings.Join(conds, " AND ")
	var total int
	if err := queryRow(ctx, `SELECT COUNT(*) FROM sora_vas_orders WHERE `+where, args...).Scan(&total); err != nil {
		return nil, 0, err
	}
	rows, err := query(ctx, `SELECT `+orderCols+` FROM sora_vas_orders WHERE `+where+` ORDER BY id DESC LIMIT ? OFFSET ?`, append(args, pageSize, (page-1)*pageSize)...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()
	res := []Order{}
	for rows.Next() {
		o, err := scanOrder(rows)
		if err != nil {
			return nil, 0, err
		}
		res = append(res, *o)
	}
	return res, total, rows.Err()
}

func DeleteOrders(ctx context.Context, ids []int64) (int64, error) {
	var n int64
	for _, id := range ids {
		r, err := exec(ctx, `DELETE FROM sora_vas_orders WHERE id = ?`, id)
		if err != nil {
			return n, err
		}
		c, _ := r.RowsAffected()
		n += c
	}
	return n, nil
}

// ---------- redeem codes ----------

type RedeemCode struct {
	ID        int64  `json:"id"`
	Code      string `json:"code"`
	Kind      string `json:"kind"`
	ProductID string `json:"product_id"`
	Name      string `json:"name"`
	Qty       int64  `json:"qty"`
	MaxUses   int64  `json:"max_uses"`
	Used      int64  `json:"used"`
	Note      string `json:"note"`
	CreatedAt int64  `json:"created_at"`
	ExpiresAt int64  `json:"expires_at"`
}

const codeAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"

func newCode() string {
	b := make([]byte, 16)
	for i := range b {
		v, _ := rand.Int(rand.Reader, big.NewInt(int64(len(codeAlphabet))))
		b[i] = codeAlphabet[v.Int64()]
	}
	s := string(b)
	return s[0:4] + "-" + s[4:8] + "-" + s[8:12] + "-" + s[12:16]
}

// NormalizeCode upper-cases and strips spaces.
func NormalizeCode(c string) string {
	return strings.ToUpper(strings.ReplaceAll(strings.TrimSpace(c), " ", ""))
}

func GenerateCodes(ctx context.Context, tpl RedeemCode, count int) ([]RedeemCode, error) {
	if count < 1 || count > 500 {
		return nil, fmt.Errorf("count must be between 1 and 500")
	}
	if tpl.MaxUses < 1 {
		tpl.MaxUses = 1
	}
	if tpl.Qty < 1 {
		tpl.Qty = 1
	}
	res := make([]RedeemCode, 0, count)
	err := withTx(ctx, func(t txq) error {
		now := time.Now().Unix()
		for i := 0; i < count; i++ {
			c := tpl
			c.Code, c.CreatedAt, c.Used = newCode(), now, 0
			if _, err := t.exec(ctx, `INSERT INTO sora_vas_codes (code, kind, product_id, name, qty, max_uses, used, note, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`,
				c.Code, c.Kind, c.ProductID, trunc(c.Name, 255), c.Qty, c.MaxUses, trunc(c.Note, 255), c.CreatedAt, c.ExpiresAt); err != nil {
				return err
			}
			res = append(res, c)
		}
		return nil
	})
	return res, err
}

const codeCols = `id, code, kind, product_id, name, qty, max_uses, used, note, created_at, expires_at`

func scanCode(sc interface{ Scan(...any) error }) (*RedeemCode, error) {
	c := &RedeemCode{}
	err := sc.Scan(&c.ID, &c.Code, &c.Kind, &c.ProductID, &c.Name, &c.Qty, &c.MaxUses, &c.Used, &c.Note, &c.CreatedAt, &c.ExpiresAt)
	return c, err
}

func ListCodes(ctx context.Context, keyword string, status, page, pageSize int) ([]RedeemCode, int, error) {
	page, pageSize = pager(page, pageSize)
	conds, args := []string{"1=1"}, []any{}
	if k := NormalizeCode(keyword); k != "" {
		like := "%" + strings.NewReplacer("%", "", "_", "").Replace(k) + "%"
		conds, args = append(conds, "(code LIKE ? OR note LIKE ?)"), append(args, like, "%"+strings.TrimSpace(keyword)+"%")
	}
	switch status {
	case 0: // usable
		conds = append(conds, "used < max_uses")
	case 1: // used up
		conds = append(conds, "used >= max_uses")
	}
	where := strings.Join(conds, " AND ")
	var total int
	if err := queryRow(ctx, `SELECT COUNT(*) FROM sora_vas_codes WHERE `+where, args...).Scan(&total); err != nil {
		return nil, 0, err
	}
	rows, err := query(ctx, `SELECT `+codeCols+` FROM sora_vas_codes WHERE `+where+` ORDER BY id DESC LIMIT ? OFFSET ?`, append(args, pageSize, (page-1)*pageSize)...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()
	res := []RedeemCode{}
	for rows.Next() {
		c, err := scanCode(rows)
		if err != nil {
			return nil, 0, err
		}
		res = append(res, *c)
	}
	return res, total, rows.Err()
}

func DeleteCodes(ctx context.Context, ids []int64) (int64, error) {
	var n int64
	for _, id := range ids {
		r, err := exec(ctx, `DELETE FROM sora_vas_codes WHERE id = ?`, id)
		if err != nil {
			return n, err
		}
		c, _ := r.RowsAffected()
		n += c
		_, _ = exec(ctx, `DELETE FROM sora_vas_code_uses WHERE code_id = ?`, id)
	}
	return n, nil
}

func GetCode(ctx context.Context, code string) (*RedeemCode, error) {
	c, err := scanCode(queryRow(ctx, `SELECT `+codeCols+` FROM sora_vas_codes WHERE code = ?`, NormalizeCode(code)))
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrCodeInvalid
	}
	return c, err
}

// CodeOrder builds the order a code delivers (product taken from current config
// so a removed product invalidates its codes).
func CodeOrder(cfg *VasConfig, uid int, c *RedeemCode) (*Order, error) {
	if c.Kind == KindPoints {
		p := Product{ID: PointsProductID, Type: KindPoints, Name: cfg.PointsName}
		raw, _ := json.Marshal(p)
		return &Order{UserID: uid, Kind: KindPoints, ProductID: PointsProductID, Name: fmt.Sprintf("%d %s", c.Qty, cfg.PointsName),
			Qty: c.Qty, Method: MethodRedeem, TradeNo: newTradeNo(), Product: raw}, nil
	}
	o, err := NewOrder(cfg, uid, c.ProductID, c.Qty, MethodRedeem)
	if err != nil {
		return nil, ErrCodeInvalid
	}
	return o, nil
}

// Redeem uses one code for a user and delivers its content.
func Redeem(ctx context.Context, cfg *VasConfig, uid int, code string) (*Order, *FulfilResult, error) {
	c, err := GetCode(ctx, code)
	if err != nil {
		return nil, nil, err
	}
	if c.ExpiresAt > 0 && c.ExpiresAt < time.Now().Unix() {
		return nil, nil, ErrCodeExpired
	}
	if c.Used >= c.MaxUses {
		return nil, nil, ErrCodeUsed
	}
	o, err := CodeOrder(cfg, uid, c)
	if err != nil {
		return nil, nil, err
	}
	o.Status, o.PaidAt, o.ProviderTradeNo = OrderPaid, time.Now().Unix(), c.Code
	var r *FulfilResult
	err = withTx(ctx, func(t txq) error {
		var n int
		if err := t.row(ctx, `SELECT COUNT(*) FROM sora_vas_code_uses WHERE code_id = ? AND user_id = ?`, c.ID, uid).Scan(&n); err != nil {
			return err
		}
		if n > 0 {
			return ErrCodeRedeemed
		}
		res, err := t.exec(ctx, `UPDATE sora_vas_codes SET used = used + 1 WHERE id = ? AND used < max_uses`, c.ID)
		if err != nil {
			return err
		}
		if n, _ := res.RowsAffected(); n == 0 {
			return ErrCodeUsed
		}
		if err := t.insertOrder(ctx, o); err != nil {
			return err
		}
		if _, err := t.exec(ctx, `INSERT INTO sora_vas_code_uses (code_id, user_id, order_id, created_at) VALUES (?, ?, ?, ?)`, c.ID, uid, o.ID, o.PaidAt); err != nil {
			return err
		}
		r, err = t.fulfil(ctx, o)
		return err
	})
	if err != nil {
		return nil, nil, err
	}
	Record(ctx, AuditRedeemGiftCode, uid, c.Code, map[string]any{"code_id": c.ID, "payment_id": o.ID, "kind": c.Kind, "qty": c.Qty})
	if r.Kind == KindStorage {
		refreshUserPacks(ctx, uid)
	}
	r.audit(ctx, o)
	return o, r, nil
}

// ---------- background job ----------

var vasOnce sync.Once

func startVasLoop() {
	vasOnce.Do(func() { go vasLoop() })
}

func vasLoop() {
	// SORA_TEST_FAST_LOOP=1 (tests only): run every 10s and check quota each time.
	every, pause := 5, time.Minute
	if os.Getenv("SORA_TEST_FAST_LOOP") == "1" {
		every, pause = 1, 10*time.Second
	}
	time.Sleep(pause / 2)
	for i := 0; ; i++ {
		VasHousekeeping(context.Background())
		if i%every == 0 {
			QuotaCheck(context.Background()) // 空盒 Sora batch F: 封禁缓冲期
		}
		time.Sleep(pause)
	}
}

// VasHousekeeping expires storage packs, ends group subscriptions and cancels
// stale pending orders.
func VasHousekeeping(ctx context.Context) {
	if s.db == nil {
		return
	}
	now := time.Now().Unix()
	_ = refreshAllPacks(ctx)
	rows, err := query(ctx, `SELECT user_id FROM sora_vas_group_subs WHERE expires_at <= ?`, now)
	if err == nil {
		uids := []int{}
		for rows.Next() {
			var uid int
			if rows.Scan(&uid) == nil {
				uids = append(uids, uid)
			}
		}
		rows.Close()
		for _, uid := range uids {
			_, _ = EndGroupSub(ctx, uid, "expired")
		}
	}
	ttl := LoadVasConfig(ctx).OrderTTL
	_, _ = exec(ctx, `UPDATE sora_vas_orders SET status = ?, updated_at = ? WHERE status = ? AND created_at < ?`,
		OrderCancelled, now, OrderPending, now-int64(ttl/time.Second))
	// Drop packs that expired more than 90 days ago.
	_, _ = exec(ctx, `DELETE FROM sora_vas_packs WHERE expires_at < ?`, now-90*86400)
}

// ForgetVasUser removes VAS rows of a deleted user (orders are kept for the books).
func ForgetVasUser(ctx context.Context, uid int) {
	for _, q := range []string{`DELETE FROM sora_vas_points WHERE user_id = ?`, `DELETE FROM sora_vas_packs WHERE user_id = ?`,
		`DELETE FROM sora_vas_group_subs WHERE user_id = ?`} {
		_, _ = exec(ctx, q, uid)
	}
	packMu.Lock()
	delete(packs, uid)
	packMu.Unlock()
	ForgetBatchFUser(ctx, uid)
}
