package controllers

// 空盒 Sora: 增值服务 (VAS) endpoints — shop, orders, EPay, points, redeem codes.

import (
	"context"
	"errors"
	"fmt"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/cloudreve/Cloudreve/v4/application/dependency"
	"github.com/cloudreve/Cloudreve/v4/ent"
	"github.com/cloudreve/Cloudreve/v4/ent/group"
	"github.com/cloudreve/Cloudreve/v4/ent/user"
	"github.com/cloudreve/Cloudreve/v4/inventory"
	"github.com/cloudreve/Cloudreve/v4/pkg/email"
	"github.com/cloudreve/Cloudreve/v4/pkg/serializer"
	"github.com/cloudreve/Cloudreve/v4/pkg/sora"
	"github.com/gin-gonic/gin"
)

type soraVasMethod struct {
	ID string `json:"id"`
}

type soraVasConfigOut struct {
	Enabled        bool            `json:"enabled"`
	ShopNav        bool            `json:"shop_nav"`
	CurrencyCode   string          `json:"currency_code"`
	CurrencySymbol string          `json:"currency_symbol"`
	CurrencyUnit   int64           `json:"currency_unit"`
	PointsName     string          `json:"points_name"`
	PointsPrice    int64           `json:"points_price"`
	CheckinPoints  int64           `json:"checkin_points"`
	Products       []sora.Product  `json:"products"`
	Methods        []soraVasMethod `json:"methods"`
	ProviderName   string          `json:"provider_name,omitempty"`
	// 空盒 Sora batch F: paid shares
	ShareAnonPurchase bool `json:"share_anon_purchase,omitempty"`
	// 空盒 Sora batch G: sharer commission (%) for the share dialog hint
	ShareCommission int64 `json:"share_commission"`
}

// SoraVasConfig GET /sora/vas/config (public)
func SoraVasConfig(c *gin.Context) {
	cfg := sora.LoadVasConfig(c)
	out := soraVasConfigOut{Enabled: cfg.Enabled, Products: []sora.Product{}, Methods: []soraVasMethod{}}
	out.CurrencyCode, out.CurrencySymbol, out.CurrencyUnit = cfg.CurrencyCode, cfg.CurrencySymbol, cfg.CurrencyUnit
	out.PointsName = cfg.PointsName
	if cfg.Enabled {
		out.ShopNav = cfg.ShopNav
		out.PointsPrice, out.CheckinPoints = cfg.PointsPrice, cfg.CheckinPoints
		out.ShareAnonPurchase = sora.LoadMisc(c).ShareAnonBuy
		out.ShareCommission = sora.LoadMisc(c).ShareCommission
		for _, p := range cfg.Products {
			if !p.Disabled {
				out.Products = append(out.Products, p)
			}
		}
		if cfg.EPay.Usable() {
			out.ProviderName = cfg.EPay.Name
			for _, m := range sora.EPayMethods {
				if cfg.EPay.HasMethod(m) {
					out.Methods = append(out.Methods, soraVasMethod{ID: m})
				}
			}
		}
	}
	c.JSON(200, serializer.Response{Data: out})
}

func soraVasRequireEnabled(c *gin.Context) (*sora.VasConfig, bool) {
	cfg := sora.LoadVasConfig(c)
	if !cfg.Enabled {
		soraFail(c, serializer.CodeFeatureNotEnabled, "增值服务未开启", nil)
		return nil, false
	}
	return cfg, true
}

type soraGroupBrief struct {
	ID   int    `json:"id"`
	Name string `json:"name"`
}

func soraGroupNames(c *gin.Context, ids ...int) map[int]string {
	res := map[int]string{}
	gs, err := dependency.FromContext(c).DBClient().Group.Query().Where(group.IDIn(ids...)).All(c)
	if err == nil {
		for _, g := range gs {
			res[g.ID] = g.Name
		}
	}
	return res
}

type soraVasSubOut struct {
	*sora.GroupSub
	GroupName     string `json:"group_name"`
	PrevGroupName string `json:"prev_group_name"`
}

func soraVasUserState(c *gin.Context, uid int) (gin.H, error) {
	packs, err := sora.ActivePacks(c, uid)
	if err != nil {
		return nil, err
	}
	sub, err := sora.GetGroupSub(c, uid)
	if err != nil {
		return nil, err
	}
	var subOut *soraVasSubOut
	if sub != nil {
		names := soraGroupNames(c, sub.GroupID, sub.PrevGroupID)
		subOut = &soraVasSubOut{GroupSub: sub, GroupName: names[sub.GroupID], PrevGroupName: names[sub.PrevGroupID]}
	}
	return gin.H{"points": sora.Points(c, uid), "packs": packs, "pack_total": sora.PackBytes(uid), "subscription": subOut}, nil
}

// SoraVasMe GET /sora/vas/me
func SoraVasMe(c *gin.Context) {
	u := inventory.UserFromContext(c)
	st, err := soraVasUserState(c, u.ID)
	if err != nil {
		soraFail(c, serializer.CodeDBError, "Failed to load VAS state", err)
		return
	}
	c.JSON(200, serializer.Response{Data: st})
}

// SoraVasPointsLog GET /sora/vas/points?page=&page_size=
func SoraVasPointsLog(c *gin.Context) {
	u := inventory.UserFromContext(c)
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	size, _ := strconv.Atoi(c.DefaultQuery("page_size", "20"))
	logs, total, err := sora.ListPointsLog(c, u.ID, page, size)
	if err != nil {
		soraFail(c, serializer.CodeDBError, "Failed to list points", err)
		return
	}
	c.JSON(200, serializer.Response{Data: gin.H{"logs": logs, "total": total, "points": sora.Points(c, u.ID)}})
}

// soraOrderOut hides the internal product snapshot from users.
func soraOrderOut(o *sora.Order) gin.H {
	return gin.H{"id": o.ID, "trade_no": o.TradeNo, "kind": o.Kind, "product_id": o.ProductID, "name": o.Name, "qty": o.Qty,
		"method": o.Method, "currency": o.Currency, "unit_price": o.UnitPrice, "amount": o.Amount, "status": o.Status,
		"created_at": o.CreatedAt, "paid_at": o.PaidAt}
}

// SoraVasOrders GET /sora/vas/orders
func SoraVasOrders(c *gin.Context) {
	u := inventory.UserFromContext(c)
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	size, _ := strconv.Atoi(c.DefaultQuery("page_size", "20"))
	orders, total, err := sora.ListOrders(c, sora.OrderFilter{UserID: u.ID, Status: -1}, page, size)
	if err != nil {
		soraFail(c, serializer.CodeDBError, "Failed to list orders", err)
		return
	}
	out := make([]gin.H, 0, len(orders))
	for i := range orders {
		out = append(out, soraOrderOut(&orders[i]))
	}
	c.JSON(200, serializer.Response{Data: gin.H{"orders": out, "total": total}})
}

type soraCreateOrderReq struct {
	ProductID string `json:"product_id" binding:"required"`
	Qty       int64  `json:"qty"`
	Method    string `json:"method" binding:"required"`
}

func soraVasURLs(c *gin.Context, tradeNo string) (notify, ret, site string) {
	settings := dependency.FromContext(c).SettingProvider()
	base := strings.TrimSuffix(settings.SiteURL(c).String(), "/")
	return base + "/api/v4/sora/vas/notify/epay", base + "/shop/result?order=" + tradeNo, settings.SiteBasic(c).Name
}

// SoraVasCreateOrder POST /sora/vas/order
func SoraVasCreateOrder(c *gin.Context) {
	cfg, ok := soraVasRequireEnabled(c)
	if !ok {
		return
	}
	var req soraCreateOrderReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(200, ErrorResponse(err))
		return
	}
	u := inventory.UserFromContext(c)
	if req.Method != sora.MethodPoints {
		if !sora.IsEPayMethod(req.Method) || !cfg.EPay.Usable() || !cfg.EPay.HasMethod(req.Method) {
			soraFail(c, serializer.CodeParamErr, "不支持的支付方式", nil)
			return
		}
	}
	o, err := sora.NewOrder(cfg, u.ID, req.ProductID, req.Qty, req.Method)
	if err != nil {
		soraFail(c, serializer.CodeParamErr, err.Error(), nil)
		return
	}
	if o.Kind == sora.KindGroup && u.GroupUsers == sora.AdminGroupID {
		soraFail(c, serializer.CodeParamErr, "管理员无法购买用户组", nil)
		return
	}
	if req.Method == sora.MethodPoints {
		r, err := sora.PayWithPoints(c, o)
		if err != nil {
			if errors.Is(err, sora.ErrInsufficientPoint) {
				soraFail(c, serializer.CodeParamErr, cfg.PointsName+"不足", nil)
				return
			}
			soraFail(c, serializer.CodeDBError, "支付失败", err)
			return
		}
		soraSendReceipt(c, o)
		c.JSON(200, serializer.Response{Data: gin.H{"order": soraOrderOut(o), "result": r}})
		return
	}
	if err := sora.CreatePendingOrder(c, o); err != nil {
		soraFail(c, serializer.CodeDBError, "Failed to create order", err)
		return
	}
	notify, ret, site := soraVasURLs(c, o.TradeNo)
	out := gin.H{"order": soraOrderOut(o)}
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

var (
	soraQueryMu   sync.Mutex
	soraQueryLast = map[string]time.Time{}
)

// soraActiveQuery asks the gateway about a pending order at most every 5s.
func soraActiveQuery(c *gin.Context, cfg *sora.VasConfig, o *sora.Order) *sora.Order {
	if o.Status != sora.OrderPending || !sora.IsEPayMethod(o.Method) || !cfg.EPay.Usable() || time.Now().Unix()-o.CreatedAt < 3 {
		return o
	}
	soraQueryMu.Lock()
	if t, ok := soraQueryLast[o.TradeNo]; ok && time.Since(t) < 5*time.Second {
		soraQueryMu.Unlock()
		return o
	}
	soraQueryLast[o.TradeNo] = time.Now()
	if len(soraQueryLast) > 5000 {
		soraQueryLast = map[string]time.Time{o.TradeNo: time.Now()}
	}
	soraQueryMu.Unlock()
	paid, ptn, money, err := sora.EPayQuery(c, cfg, o.TradeNo)
	if err != nil || !paid {
		return o
	}
	if amt, ok := sora.ParseMoney(money, cfg.CurrencyUnit); !ok || amt != o.Amount {
		return o
	}
	no, newly, err := sora.MarkPaid(c, o.TradeNo, ptn)
	if err == nil && newly {
		soraSendReceipt(c, no)
	}
	if no != nil {
		return no
	}
	return o
}

func soraOwnOrder(c *gin.Context) (*sora.Order, bool) {
	u := inventory.UserFromContext(c)
	o, err := sora.GetOrder(c, c.Param("trade_no"))
	if err != nil || o.UserID != u.ID {
		soraFail(c, serializer.CodeNotFound, "订单不存在", nil)
		return nil, false
	}
	return o, true
}

// SoraVasGetOrder GET /sora/vas/order/:trade_no
func SoraVasGetOrder(c *gin.Context) {
	o, ok := soraOwnOrder(c)
	if !ok {
		return
	}
	o = soraActiveQuery(c, sora.LoadVasConfig(c), o)
	c.JSON(200, serializer.Response{Data: soraOrderOut(o)})
}

// SoraVasCancelOrder POST /sora/vas/order/:trade_no/cancel
func SoraVasCancelOrder(c *gin.Context) {
	o, ok := soraOwnOrder(c)
	if !ok {
		return
	}
	if _, err := sora.CancelOrder(c, o.ID); err != nil {
		soraFail(c, serializer.CodeDBError, "Failed to cancel order", err)
		return
	}
	o, _ = sora.GetOrder(c, o.TradeNo)
	c.JSON(200, serializer.Response{Data: soraOrderOut(o)})
}

func soraEPayParams(c *gin.Context) map[string]string {
	p := map[string]string{}
	for k, v := range c.Request.URL.Query() {
		if len(v) > 0 {
			p[k] = v[0]
		}
	}
	if c.Request.Method == "POST" {
		_ = c.Request.ParseForm()
		for k, v := range c.Request.PostForm {
			if len(v) > 0 {
				p[k] = v[0]
			}
		}
	}
	return p
}

// SoraVasNotifyEPay GET|POST /sora/vas/notify/epay (public, called by the gateway)
func SoraVasNotifyEPay(c *gin.Context) {
	cfg := sora.LoadVasConfig(c)
	res, err := sora.HandleEPayCallback(c, cfg, soraEPayParams(c))
	if err != nil {
		dependency.FromContext(c).Logger().Warning("空盒 Sora: EPay notify rejected: %s", err)
		c.String(200, "fail")
		return
	}
	if res.Newly {
		soraSendReceipt(c, res.Order)
	}
	c.String(200, "success")
}

type soraReturnReq struct {
	Params map[string]string `json:"params"`
}

// SoraVasReturn POST /sora/vas/return — the result page forwards the signed
// return_url parameters; valid ones are processed like a notify.
func SoraVasReturn(c *gin.Context) {
	var req soraReturnReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(200, ErrorResponse(err))
		return
	}
	u := inventory.UserFromContext(c)
	cfg := sora.LoadVasConfig(c)
	if o, err := sora.GetOrder(c, req.Params["out_trade_no"]); err == nil && o.UserID == u.ID && req.Params["sign"] != "" {
		if res, err := sora.HandleEPayCallback(c, cfg, req.Params); err == nil && res.Newly {
			soraSendReceipt(c, res.Order)
		}
	}
	c.JSON(200, serializer.Response{})
}

type soraRedeemReq struct {
	Code string `json:"code" binding:"required"`
}

func soraRedeemErr(c *gin.Context, err error) {
	switch {
	case errors.Is(err, sora.ErrCodeInvalid):
		soraFail(c, serializer.CodeNotFound, "兑换码无效", nil)
	case errors.Is(err, sora.ErrCodeUsed):
		soraFail(c, serializer.CodeConflict, "兑换码已被使用", nil)
	case errors.Is(err, sora.ErrCodeRedeemed):
		soraFail(c, serializer.CodeConflict, "你已兑换过此兑换码", nil)
	case errors.Is(err, sora.ErrCodeExpired):
		soraFail(c, serializer.CodeConflict, "兑换码已过期", nil)
	case errors.Is(err, sora.ErrAdminGroup):
		soraFail(c, serializer.CodeParamErr, "管理员无法兑换用户组", nil)
	default:
		soraFail(c, serializer.CodeDBError, "兑换失败", err)
	}
}

// SoraVasPreviewCode GET /sora/vas/redeem/:code
func SoraVasPreviewCode(c *gin.Context) {
	cfg, ok := soraVasRequireEnabled(c)
	if !ok {
		return
	}
	code, err := sora.GetCode(c, c.Param("code"))
	if err != nil {
		soraRedeemErr(c, err)
		return
	}
	o, err := sora.CodeOrder(cfg, 0, code)
	if err != nil {
		soraRedeemErr(c, err)
		return
	}
	p := o.ProductSnapshot()
	c.JSON(200, serializer.Response{Data: gin.H{"kind": code.Kind, "name": p.Name, "qty": code.Qty, "product": p,
		"used_up": code.Used >= code.MaxUses, "expired": code.ExpiresAt > 0 && code.ExpiresAt < time.Now().Unix()}})
}

// SoraVasRedeem POST /sora/vas/redeem
func SoraVasRedeem(c *gin.Context) {
	cfg, ok := soraVasRequireEnabled(c)
	if !ok {
		return
	}
	var req soraRedeemReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(200, ErrorResponse(err))
		return
	}
	u := inventory.UserFromContext(c)
	if !sora.Allow(fmt.Sprintf("vas-redeem-%d", u.ID), 20, time.Hour) {
		soraFail(c, serializer.CodeParamErr, "尝试次数过多，请稍后再试", nil)
		return
	}
	if code, err := sora.GetCode(c, req.Code); err == nil && code.Kind == sora.KindGroup && u.GroupUsers == sora.AdminGroupID {
		soraRedeemErr(c, sora.ErrAdminGroup)
		return
	}
	o, r, err := sora.Redeem(c, cfg, u.ID, req.Code)
	if err != nil {
		soraRedeemErr(c, err)
		return
	}
	c.JSON(200, serializer.Response{Data: gin.H{"order": soraOrderOut(o), "result": r}})
}

// ---------- receipt email ----------

func soraMethodName(m, lang, pointsName string) string {
	en := strings.HasPrefix(strings.ToLower(lang), "en")
	switch m {
	case "alipay":
		if en {
			return "Alipay"
		}
		return "支付宝"
	case "wxpay":
		if en {
			return "WeChat Pay"
		}
		return "微信支付"
	case "qqpay":
		if en {
			return "QQ Wallet"
		}
		return "QQ 钱包"
	case sora.MethodPoints:
		return pointsName
	}
	return m
}

func soraSendReceipt(c *gin.Context, o *sora.Order) {
	if o == nil || o.Method == sora.MethodRedeem || o.Method == sora.MethodAdmin {
		return
	}
	dep := dependency.FromContext(c)
	cfg := sora.LoadVasConfig(c)
	order := *o
	go func() {
		bg := context.Background()
		u, err := dep.DBClient().User.Query().Where(user.ID(order.UserID)).Only(bg)
		if err != nil || u.Email == "" || u.Status != user.StatusActive {
			return
		}
		settings := dep.SettingProvider()
		lang := ""
		if u.Settings != nil {
			lang = u.Settings.Language
		}
		amount := cfg.CurrencySymbol + sora.FormatMoney(order.Amount, cfg.CurrencyUnit)
		if order.Currency == sora.CurrencyPoints {
			amount = fmt.Sprintf("%d %s", order.Amount, cfg.PointsName)
		}
		paidAt := time.Unix(order.PaidAt, 0).In(time.FixedZone("CST", 8*3600)).Format("2006-01-02 15:04:05")
		url := strings.TrimSuffix(settings.SiteURL(bg).String(), "/") + "/shop?tab=orders"
		title, body, err := email.NewReceiptEmail(bg, settings, u, url, email.ReceiptOrder{
			Name: order.Name, TradeNo: order.TradeNo, Amount: amount, Method: soraMethodName(order.Method, lang, cfg.PointsName),
			PaidAt: paidAt, Qty: order.Qty})
		if err != nil {
			dep.Logger().Warning("空盒 Sora: failed to render receipt email: %s", err)
			return
		}
		if err := dep.EmailClient(bg).Send(bg, u.Email, title, body); err != nil {
			dep.Logger().Warning("空盒 Sora: failed to send receipt email for %s: %s", order.TradeNo, err)
		}
	}()
}

// ---------- admin ----------

type soraAdminOrderOut struct {
	sora.Order
	User *soraUserBrief `json:"user,omitempty"`
}

// SoraAdminVasOrders GET /admin/sora/vas/orders
func SoraAdminVasOrders(c *gin.Context) {
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	size, _ := strconv.Atoi(c.DefaultQuery("page_size", "20"))
	status, err := strconv.Atoi(c.DefaultQuery("status", "-1"))
	if err != nil {
		status = -1
	}
	uid, _ := strconv.Atoi(c.Query("user_id"))
	f := sora.OrderFilter{UserID: uid, Status: status, Kind: c.Query("kind"), Method: c.Query("method"), Keyword: c.Query("keyword")}
	orders, total, err := sora.ListOrders(c, f, page, size)
	if err != nil {
		soraFail(c, serializer.CodeDBError, "Failed to list orders", err)
		return
	}
	ids := []int{}
	for _, o := range orders {
		ids = append(ids, o.UserID)
	}
	users := soraBriefUsers(c, ids)
	out := make([]soraAdminOrderOut, 0, len(orders))
	for _, o := range orders {
		r := soraAdminOrderOut{Order: o}
		if u, ok := users[o.UserID]; ok {
			r.User = &u
		}
		out = append(out, r)
	}
	c.JSON(200, serializer.Response{Data: gin.H{"orders": out, "total": total}})
}

type soraOrderActionReq struct {
	Action string `json:"action" binding:"required"`
}

// SoraAdminVasOrderAction POST /admin/sora/vas/orders/:id/action {action: mark_paid|cancel}
func SoraAdminVasOrderAction(c *gin.Context) {
	var req soraOrderActionReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(200, ErrorResponse(err))
		return
	}
	id, _ := strconv.ParseInt(c.Param("id"), 10, 64)
	o, err := sora.GetOrderByID(c, id)
	if err != nil {
		soraFail(c, serializer.CodeNotFound, "订单不存在", nil)
		return
	}
	switch req.Action {
	case "mark_paid":
		if o.Currency == sora.CurrencyPoints {
			soraFail(c, serializer.CodeParamErr, "积分订单无需手动标记", nil)
			return
		}
		no, newly, err := sora.MarkPaid(c, o.TradeNo, "")
		if err != nil {
			soraFail(c, serializer.CodeInternalSetting, "发货失败："+err.Error(), nil)
			return
		}
		if newly {
			soraSendReceipt(c, no)
		}
	case "cancel":
		if _, err := sora.CancelOrder(c, o.ID); err != nil {
			soraFail(c, serializer.CodeDBError, "Failed to cancel order", err)
			return
		}
	default:
		soraFail(c, serializer.CodeParamErr, "unknown action", nil)
		return
	}
	o, _ = sora.GetOrderByID(c, id)
	c.JSON(200, serializer.Response{Data: o})
}

type soraIDsReq struct {
	IDs []int64 `json:"ids" binding:"required"`
}

// SoraAdminVasDeleteOrders POST /admin/sora/vas/orders/delete
func SoraAdminVasDeleteOrders(c *gin.Context) {
	var req soraIDsReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(200, ErrorResponse(err))
		return
	}
	n, err := sora.DeleteOrders(c, req.IDs)
	if err != nil {
		soraFail(c, serializer.CodeDBError, "Failed to delete orders", err)
		return
	}
	c.JSON(200, serializer.Response{Data: gin.H{"deleted": n}})
}

// SoraAdminVasCodes GET /admin/sora/vas/codes
func SoraAdminVasCodes(c *gin.Context) {
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	size, _ := strconv.Atoi(c.DefaultQuery("page_size", "20"))
	status, err := strconv.Atoi(c.DefaultQuery("status", "-1"))
	if err != nil {
		status = -1
	}
	codes, total, err := sora.ListCodes(c, c.Query("keyword"), status, page, size)
	if err != nil {
		soraFail(c, serializer.CodeDBError, "Failed to list codes", err)
		return
	}
	c.JSON(200, serializer.Response{Data: gin.H{"codes": codes, "total": total}})
}

type soraGenCodesReq struct {
	Kind        string `json:"kind" binding:"required"`
	ProductID   string `json:"product_id"`
	Qty         int64  `json:"qty"`
	Count       int    `json:"count"`
	MaxUses     int64  `json:"max_uses"`
	ExpiresDays int    `json:"expires_days"`
	Note        string `json:"note"`
}

// SoraAdminVasGenCodes POST /admin/sora/vas/codes
func SoraAdminVasGenCodes(c *gin.Context) {
	var req soraGenCodesReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(200, ErrorResponse(err))
		return
	}
	cfg := sora.LoadVasConfig(c)
	tpl := sora.RedeemCode{Kind: req.Kind, Qty: req.Qty, MaxUses: req.MaxUses, Note: strings.TrimSpace(req.Note)}
	switch req.Kind {
	case sora.KindPoints:
		tpl.ProductID, tpl.Name = sora.PointsProductID, cfg.PointsName
	case sora.KindStorage, sora.KindGroup:
		p, ok := cfg.Product(req.ProductID)
		if !ok || p.Type != req.Kind {
			soraFail(c, serializer.CodeParamErr, "商品不存在", nil)
			return
		}
		tpl.ProductID, tpl.Name = p.ID, p.Name
	default:
		soraFail(c, serializer.CodeParamErr, "unknown kind", nil)
		return
	}
	if tpl.Qty < 1 || tpl.Qty > 100000000 {
		soraFail(c, serializer.CodeParamErr, "数量无效", nil)
		return
	}
	if req.ExpiresDays > 0 {
		tpl.ExpiresAt = time.Now().Add(time.Duration(req.ExpiresDays) * 24 * time.Hour).Unix()
	}
	codes, err := sora.GenerateCodes(c, tpl, req.Count)
	if err != nil {
		soraFail(c, serializer.CodeParamErr, err.Error(), nil)
		return
	}
	c.JSON(200, serializer.Response{Data: gin.H{"codes": codes}})
}

// SoraAdminVasDeleteCodes POST /admin/sora/vas/codes/delete
func SoraAdminVasDeleteCodes(c *gin.Context) {
	var req soraIDsReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(200, ErrorResponse(err))
		return
	}
	n, err := sora.DeleteCodes(c, req.IDs)
	if err != nil {
		soraFail(c, serializer.CodeDBError, "Failed to delete codes", err)
		return
	}
	c.JSON(200, serializer.Response{Data: gin.H{"deleted": n}})
}

func soraAdminUID(c *gin.Context) (*ent.User, bool) {
	id, _ := strconv.Atoi(c.Param("id"))
	u, err := dependency.FromContext(c).DBClient().User.Query().Where(user.ID(id)).Only(c)
	if err != nil {
		soraFail(c, serializer.CodeNotFound, "用户不存在", nil)
		return nil, false
	}
	return u, true
}

// SoraAdminVasUser GET /admin/sora/vas/user/:id
func SoraAdminVasUser(c *gin.Context) {
	u, ok := soraAdminUID(c)
	if !ok {
		return
	}
	st, err := soraVasUserState(c, u.ID)
	if err != nil {
		soraFail(c, serializer.CodeDBError, "Failed to load VAS state", err)
		return
	}
	logs, _, _ := sora.ListPointsLog(c, u.ID, 1, 20)
	st["logs"] = logs
	c.JSON(200, serializer.Response{Data: st})
}

type soraAdjustPointsReq struct {
	Delta  int64  `json:"delta"`
	Reason string `json:"reason"`
}

// SoraAdminVasAdjustPoints POST /admin/sora/vas/user/:id/points
func SoraAdminVasAdjustPoints(c *gin.Context) {
	u, ok := soraAdminUID(c)
	if !ok {
		return
	}
	var req soraAdjustPointsReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(200, ErrorResponse(err))
		return
	}
	if req.Delta == 0 {
		soraFail(c, serializer.CodeParamErr, "变动不能为 0", nil)
		return
	}
	admin := inventory.UserFromContext(c)
	ref := strings.TrimSpace(req.Reason)
	if ref == "" {
		ref = fmt.Sprintf("admin #%d", admin.ID)
	}
	bal, err := sora.AddPoints(c, u.ID, req.Delta, "admin", ref, true)
	if err != nil {
		soraFail(c, serializer.CodeDBError, "Failed to change points", err)
		return
	}
	c.JSON(200, serializer.Response{Data: gin.H{"points": bal}})
}

// SoraAdminVasDeletePack DELETE /admin/sora/vas/pack/:id
func SoraAdminVasDeletePack(c *gin.Context) {
	id, _ := strconv.ParseInt(c.Param("id"), 10, 64)
	if err := sora.DeletePack(c, id); err != nil {
		soraFail(c, serializer.CodeNotFound, "容量包不存在", nil)
		return
	}
	c.JSON(200, serializer.Response{})
}

// SoraAdminVasEndSub DELETE /admin/sora/vas/user/:id/subscription
func SoraAdminVasEndSub(c *gin.Context) {
	u, ok := soraAdminUID(c)
	if !ok {
		return
	}
	if _, err := sora.EndGroupSub(c, u.ID, "admin"); err != nil {
		soraFail(c, serializer.CodeDBError, "Failed to end subscription", err)
		return
	}
	c.JSON(200, serializer.Response{})
}
