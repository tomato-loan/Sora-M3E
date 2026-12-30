package sora

// 空盒 Sora: VAS unit tests (sqlite temp DB).

import (
	"context"
	"database/sql"
	"encoding/json"
	"path/filepath"
	"testing"
	"time"

	_ "modernc.org/sqlite"
)

func vasTestDB(t *testing.T) context.Context {
	db, err := sql.Open("sqlite", filepath.Join(t.TempDir(), "v.db"))
	if err != nil {
		t.Fatal(err)
	}
	db.SetMaxOpenConns(1)
	SetDB(db, "sqlite")
	ctx := context.Background()
	for _, q := range []string{
		`CREATE TABLE settings (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE, value TEXT)`,
		`CREATE TABLE groups (id INTEGER PRIMARY KEY, name TEXT)`,
		`CREATE TABLE users (id INTEGER PRIMARY KEY, group_users INTEGER)`,
		`INSERT INTO groups (id, name) VALUES (1, 'Admin'), (2, 'User'), (3, 'VIP')`,
		`INSERT INTO users (id, group_users) VALUES (1, 1), (10, 2), (11, 2)`,
	} {
		if _, err := db.Exec(q); err != nil {
			t.Fatal(err)
		}
	}
	if err := Init(ctx); err != nil {
		t.Fatal(err)
	}
	prods, _ := json.Marshal([]Product{
		{ID: "pack10", Type: KindStorage, Name: "10G", Price: 500, Points: 50, Size: 10 << 30, Days: 30},
		{ID: "vip", Type: KindGroup, Name: "VIP", Price: 1000, Points: 100, GroupID: 3, Days: 30},
	})
	set := map[string]string{SettingVasEnabled: "1", SettingVasProducts: string(prods), SettingVasPointsPrice: "10",
		SettingVasEPay:         `{"enabled":true,"api_url":"http://pay.test/","pid":"1001","key":"KEY","methods":["alipay"]}`,
		SettingVasSignupPoints: "200", SettingAuditEnabled: "0"}
	for k, v := range set {
		if _, err := db.Exec(`INSERT INTO settings (name, value) VALUES (?, ?)`, k, v); err != nil {
			t.Fatal(err)
		}
	}
	ReloadConfig()
	return ctx
}

func TestEPaySignVector(t *testing.T) {
	p := map[string]string{"pid": "1001", "type": "alipay", "out_trade_no": "T1", "notify_url": "http://a/n", "return_url": "http://a/r",
		"name": "VIP", "money": "1.00", "sign_type": "MD5", "sitename": ""}
	if got := EPaySign(p, "KEY"); got != "8e6412afafc2739a796dddc18ee12c19" {
		t.Fatalf("sign %s", got)
	}
	p["sign"] = "8E6412AFAFC2739A796DDDC18EE12C19"
	if !EPayVerify(p, "KEY") || EPayVerify(p, "KEY2") {
		t.Fatal("verify")
	}
	if FormatMoney(1250, 100) != "12.50" || FormatMoney(5, 100) != "0.05" || FormatMoney(7, 1) != "7" {
		t.Fatal("format")
	}
	if v, ok := ParseMoney("12.5", 100); !ok || v != 1250 {
		t.Fatal("parse")
	}
	if _, ok := ParseMoney("12.505", 100); ok {
		t.Fatal("parse fraction")
	}
}

func TestVasFlows(t *testing.T) {
	ctx := vasTestDB(t)
	cfg := LoadVasConfig(ctx)
	if !cfg.Enabled || len(cfg.Products) != 2 {
		t.Fatalf("cfg %+v", cfg)
	}
	GrantSignupPoints(ctx, 10)
	if Points(ctx, 10) != 200 {
		t.Fatal("signup points")
	}
	// points pay: storage pack
	o, err := NewOrder(cfg, 10, "pack10", 2, MethodPoints)
	if err != nil {
		t.Fatal(err)
	}
	if o.Amount != 100 {
		t.Fatalf("amount %d", o.Amount)
	}
	if _, err := PayWithPoints(ctx, o); err != nil {
		t.Fatal(err)
	}
	if Points(ctx, 10) != 100 || PackBytes(10) != 10<<30 {
		t.Fatalf("after pack: %d %d", Points(ctx, 10), PackBytes(10))
	}
	// insufficient points
	o2, _ := NewOrder(cfg, 10, "vip", 2, MethodPoints)
	if _, err := PayWithPoints(ctx, o2); err != ErrInsufficientPoint {
		t.Fatalf("want insufficient, got %v", err)
	}
	if Points(ctx, 10) != 100 {
		t.Fatal("rolled back points")
	}
	// epay order + callback
	o3, _ := NewOrder(cfg, 11, "vip", 1, "alipay")
	if err := CreatePendingOrder(ctx, o3); err != nil {
		t.Fatal(err)
	}
	params := map[string]string{"pid": "1001", "trade_no": "P1", "out_trade_no": o3.TradeNo, "type": "alipay", "name": o3.Name,
		"money": "10.00", "trade_status": "TRADE_SUCCESS", "sign_type": "MD5"}
	bad := map[string]string{}
	for k, v := range params {
		bad[k] = v
	}
	bad["money"] = "1.00"
	bad["sign"] = EPaySign(bad, "KEY")
	if _, err := HandleEPayCallback(ctx, cfg, bad); err == nil {
		t.Fatal("wrong amount accepted")
	}
	params["sign"] = "deadbeef"
	if _, err := HandleEPayCallback(ctx, cfg, params); err == nil {
		t.Fatal("wrong sign accepted")
	}
	params["sign"] = EPaySign(params, "KEY")
	r, err := HandleEPayCallback(ctx, cfg, params)
	if err != nil || !r.Newly {
		t.Fatalf("callback %v %+v", err, r)
	}
	r, err = HandleEPayCallback(ctx, cfg, params)
	if err != nil || r.Newly {
		t.Fatalf("replay %v %+v", err, r)
	}
	var g int
	_ = queryRow(ctx, `SELECT group_users FROM users WHERE id = 11`).Scan(&g)
	sub, _ := GetGroupSub(ctx, 11)
	if g != 3 || sub == nil || sub.PrevGroupID != 2 {
		t.Fatalf("group %d sub %+v", g, sub)
	}
	// renew extends expiry
	o4, _ := NewOrder(cfg, 11, "vip", 1, MethodAdmin)
	_ = withTx(ctx, func(tx txq) error { return tx.insertOrder(ctx, o4) })
	if _, _, err := MarkPaid(ctx, o4.TradeNo, ""); err != nil {
		t.Fatal(err)
	}
	sub2, _ := GetGroupSub(ctx, 11)
	if sub2.ExpiresAt-sub.ExpiresAt < 29*86400 || sub2.PrevGroupID != 2 {
		t.Fatalf("renew %+v -> %+v", sub, sub2)
	}
	// expiry reverts the group
	_, _ = exec(ctx, `UPDATE sora_vas_group_subs SET expires_at = ? WHERE user_id = 11`, time.Now().Unix()-1)
	_, _ = exec(ctx, `UPDATE sora_vas_packs SET expires_at = ? WHERE user_id = 10`, time.Now().Unix()-1)
	VasHousekeeping(ctx)
	_ = queryRow(ctx, `SELECT group_users FROM users WHERE id = 11`).Scan(&g)
	if s, _ := GetGroupSub(ctx, 11); g != 2 || s != nil || PackBytes(10) != 0 {
		t.Fatalf("expiry: group %d sub %+v pack %d", g, s, PackBytes(10))
	}
	// admin cannot subscribe
	o5, _ := NewOrder(cfg, 1, "vip", 1, MethodAdmin)
	_ = withTx(ctx, func(tx txq) error { return tx.insertOrder(ctx, o5) })
	if _, _, err := MarkPaid(ctx, o5.TradeNo, ""); err != ErrAdminGroup {
		t.Fatalf("admin sub: %v", err)
	}
	if o, _ := GetOrder(ctx, o5.TradeNo); o.Status != OrderFailed {
		t.Fatalf("failed status %d", o.Status)
	}
	// redeem codes: 2 uses, once per user
	codes, err := GenerateCodes(ctx, RedeemCode{Kind: KindPoints, ProductID: PointsProductID, Qty: 30, MaxUses: 2}, 1)
	if err != nil {
		t.Fatal(err)
	}
	code := codes[0].Code
	if _, _, err := Redeem(ctx, cfg, 10, " "+code[:4]+code[4:]+" "); err != nil {
		t.Fatal(err)
	}
	if _, _, err := Redeem(ctx, cfg, 10, code); err != ErrCodeRedeemed {
		t.Fatalf("same user: %v", err)
	}
	if _, _, err := Redeem(ctx, cfg, 11, code); err != nil {
		t.Fatal(err)
	}
	if _, _, err := Redeem(ctx, cfg, 1, code); err != ErrCodeUsed {
		t.Fatalf("used up: %v", err)
	}
	if Points(ctx, 10) != 130 || Points(ctx, 11) != 30 {
		t.Fatalf("redeem points %d %d", Points(ctx, 10), Points(ctx, 11))
	}
	// stale pending order is cancelled, late valid notify still delivers
	o6, _ := NewOrder(cfg, 10, PointsProductID, 5, "alipay")
	o6.CreatedAt = time.Now().Add(-2 * time.Hour).Unix()
	_ = CreatePendingOrder(ctx, o6)
	VasHousekeeping(ctx)
	if o, _ := GetOrder(ctx, o6.TradeNo); o.Status != OrderCancelled {
		t.Fatalf("not cancelled %d", o.Status)
	}
	p6 := map[string]string{"pid": "1001", "trade_no": "P6", "out_trade_no": o6.TradeNo, "money": "0.50", "trade_status": "TRADE_SUCCESS"}
	p6["sign"] = EPaySign(p6, "KEY")
	if r, err := HandleEPayCallback(ctx, cfg, p6); err != nil || !r.Newly {
		t.Fatalf("late notify %v", err)
	}
	if Points(ctx, 10) != 135 {
		t.Fatalf("points %d", Points(ctx, 10))
	}
	if _, err := AddPoints(ctx, 10, -1000, "admin", "", true); err != nil || Points(ctx, 10) != 0 {
		t.Fatal("clamp")
	}
}
