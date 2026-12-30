package sora

// 空盒 Sora batch F unit tests (sqlite temp DB).

import (
	"context"
	"database/sql"
	"path/filepath"
	"testing"
	"time"

	_ "modernc.org/sqlite"
)

func batchFTestDB(t *testing.T, extra map[string]string) (context.Context, *sql.DB) {
	db, err := sql.Open("sqlite", filepath.Join(t.TempDir(), "f.db"))
	if err != nil {
		t.Fatal(err)
	}
	db.SetMaxOpenConns(1)
	SetDB(db, "sqlite")
	ctx := context.Background()
	for _, q := range []string{
		`CREATE TABLE settings (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE, value TEXT)`,
		`CREATE TABLE groups (id INTEGER PRIMARY KEY, name TEXT, max_storage INTEGER)`,
		`CREATE TABLE users (id INTEGER PRIMARY KEY, group_users INTEGER, storage INTEGER DEFAULT 0, status TEXT DEFAULT 'active', deleted_at DATETIME)`,
		`INSERT INTO groups (id, name, max_storage) VALUES (1, 'Admin', 100), (2, 'User', 100)`,
		`INSERT INTO users (id, group_users, storage) VALUES (1, 1, 1000), (10, 2, 10), (11, 2, 10), (12, 2, 500)`,
	} {
		if _, err := db.Exec(q); err != nil {
			t.Fatal(err)
		}
	}
	if err := Init(ctx); err != nil {
		t.Fatal(err)
	}
	set := map[string]string{SettingVasEnabled: "1", SettingVasPointsPrice: "10", SettingAuditEnabled: "0", SettingShareSell: "1",
		SettingShareCommission: "80", SettingShareAnonPurchase: "1"}
	for k, v := range extra {
		set[k] = v
	}
	for k, v := range set {
		if _, err := db.Exec(`INSERT INTO settings (name, value) VALUES (?, ?)`, k, v); err != nil {
			t.Fatal(err)
		}
	}
	ReloadConfig()
	return ctx, db
}

func TestEmailFilter(t *testing.T) {
	rules := ParseEmailRules(" QQ.com, @163.com，*.edu.cn ")
	if len(rules) != 3 || rules[0] != "qq.com" || rules[1] != "163.com" || rules[2] != "edu.cn" {
		t.Fatalf("rules %v", rules)
	}
	for email, want := range map[string]bool{"a@qq.com": true, "a@QQ.COM": true, "b@mail.163.com": true, "c@pku.edu.cn": true,
		"d@gmail.com": false, "e@notqq.com": false} {
		if got := EmailDomainMatch(email, rules); got != want {
			t.Fatalf("%s: %v", email, got)
		}
	}
	ctx, _ := batchFTestDB(t, map[string]string{SettingEmailFilter: "1", SettingEmailFilterRules: "qq.com"})
	if !EmailAllowed(ctx, "x@qq.com") || EmailAllowed(ctx, "x@gmail.com") {
		t.Fatal("whitelist")
	}
	_, _ = exec(ctx, `UPDATE settings SET value = '2' WHERE name = ?`, SettingEmailFilter)
	ReloadConfig()
	if EmailAllowed(ctx, "x@qq.com") || !EmailAllowed(ctx, "x@gmail.com") {
		t.Fatal("blacklist")
	}
	if len(ParseTickets("aaaaaaaaaaaaaaaa, short ,bbbbbbbbbbbbbbbbbbbb")) != 2 {
		t.Fatal("tickets")
	}
}

func TestPaidShare(t *testing.T) {
	ctx, _ := batchFTestDB(t, nil)
	if err := SetSharePrice(ctx, 7, 50); err != nil {
		t.Fatal(err)
	}
	if SharePrice(7) != 50 {
		t.Fatal("price")
	}
	if _, ok := ShareGate(ctx, 7, 11, false); ok {
		t.Fatal("should be locked")
	}
	if _, ok := ShareGate(ctx, 7, 11, true); !ok {
		t.Fatal("privileged")
	}
	cfg, misc := LoadVasConfig(ctx), LoadMisc(ctx)
	// Points are refused for shares (batch G: cash only).
	if _, _, err := NewShareOrder(cfg, misc, ShareOrderArgs{ShareID: 7, ShareHash: "abc", OwnerID: 10, Name: "f.zip", Price: 50, BuyerID: 11, Method: MethodPoints}); err != ErrShareCashOnly {
		t.Fatal("points purchase must fail", err)
	}
	// Logged-in cash purchase: price 50 units (¥0.50), commission 80% → 40 units / 10 per point = 4 points.
	o, ticket, err := NewShareOrder(cfg, misc, ShareOrderArgs{ShareID: 7, ShareHash: "abc", OwnerID: 10, Name: "f.zip", Price: 50, BuyerID: 11, Method: "alipay"})
	if err != nil || ticket != "" || o.Amount != 50 || o.Currency == CurrencyPoints {
		t.Fatal(err, ticket, o)
	}
	if err := CreatePendingOrder(ctx, o); err != nil {
		t.Fatal(err)
	}
	if _, _, err := MarkPaid(ctx, o.TradeNo, "P0"); err != nil {
		t.Fatal(err)
	}
	_, _, _ = MarkPaid(ctx, o.TradeNo, "P0") // notify replay
	if Points(ctx, 10) != 4 {
		t.Fatalf("owner income %d", Points(ctx, 10))
	}
	if _, ok := ShareGate(ctx, 7, 11, false); !ok {
		t.Fatal("bought share still locked")
	}
	if ShareIncome(cfg, misc, 9) != 0 || ShareIncome(cfg, misc, 500) != 40 {
		t.Fatal("income rounding")
	}
	// Anonymous money purchase: 500 units, ticket unlocks after payment.
	o3, ticket, err := NewShareOrder(cfg, misc, ShareOrderArgs{ShareID: 7, ShareHash: "abc", OwnerID: 10, Name: "f.zip", Price: 500, Method: "alipay"})
	if err != nil || ticket == "" || o3.Amount != 500 || o3.UserID != 0 {
		t.Fatal(err, ticket, o3)
	}
	if err := CreatePendingOrder(ctx, o3); err != nil {
		t.Fatal(err)
	}
	tctx := context.WithValue(ctx, ReqMetaCtx{}, ReqMeta{Tickets: []string{ticket}})
	if _, ok := ShareGate(tctx, 7, 0, false); ok {
		t.Fatal("unpaid ticket unlocked")
	}
	if _, _, err := MarkPaid(ctx, o3.TradeNo, "P1"); err != nil {
		t.Fatal(err)
	}
	if _, ok := ShareGate(tctx, 7, 0, false); !ok {
		t.Fatal("paid ticket locked")
	}
	if Points(ctx, 10) != 44 {
		t.Fatalf("owner income %d", Points(ctx, 10))
	}
	got, _ := GetOrder(ctx, o3.TradeNo)
	if got.OrderTicket() != ticket {
		t.Fatal("ticket snapshot")
	}
	// Prices are not enforced while VAS is disabled.
	_, _ = exec(ctx, `UPDATE settings SET value = '0' WHERE name = ?`, SettingVasEnabled)
	ReloadConfig()
	if _, ok := ShareGate(ctx, 7, 12, false); !ok {
		t.Fatal("vas off")
	}
	_ = SetSharePrice(ctx, 7, 0)
	if SharePrice(7) != 0 {
		t.Fatal("clear price")
	}
}

func TestQuotaFreeze(t *testing.T) {
	ctx, db := batchFTestDB(t, map[string]string{SettingBanBuffer: "60"})
	notified := 0
	OveruseNotifier = func(ctx context.Context, uid int, used, capacity int64, deadline time.Time) { notified++ }
	defer func() { OveruseNotifier = nil }()
	status := func(uid int) string {
		var s string
		_ = db.QueryRow(`SELECT status FROM users WHERE id = ?`, uid).Scan(&s)
		return s
	}
	QuotaCheck(ctx) // user 12 goes over quota (500 > 100), admin 1 is exempt
	if notified != 1 || status(12) != "active" || status(1) != "active" {
		t.Fatal("first pass", notified, status(12))
	}
	_, _ = db.Exec(`UPDATE sora_overquota SET since_at = since_at - 120`)
	QuotaCheck(ctx)
	if status(12) != "sys_banned" {
		t.Fatal("not frozen")
	}
	_, _ = db.Exec(`UPDATE users SET storage = 50 WHERE id = 12`)
	QuotaCheck(ctx)
	if status(12) != "active" {
		t.Fatal("not unfrozen")
	}
	var n int
	_ = db.QueryRow(`SELECT COUNT(*) FROM sora_overquota`).Scan(&n)
	if n != 0 || notified != 1 {
		t.Fatal("tracking rows", n)
	}
	// Disabled buffer: nothing tracked, nobody frozen.
	_, _ = db.Exec(`UPDATE users SET storage = 900 WHERE id = 12`)
	_, _ = exec(ctx, `UPDATE settings SET value = '0' WHERE name = ?`, SettingBanBuffer)
	ReloadConfig()
	QuotaCheck(ctx)
	_ = db.QueryRow(`SELECT COUNT(*) FROM sora_overquota`).Scan(&n)
	if n != 0 || status(12) != "active" {
		t.Fatal("disabled")
	}
}
