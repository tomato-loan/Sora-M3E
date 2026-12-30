package sora

// 空盒 Sora: 易支付 (EPay) compatible gateway. Protocol:
//   - page jump: GET {api}/submit.php?pid&type&out_trade_no&notify_url&return_url&name&money&sign&sign_type=MD5
//   - API order: POST {api}/mapi.php (same params + clientip/device) → {"code":1,"payurl"|"qrcode"|"urlscheme"}
//   - query:     GET  {api}/api.php?act=order&pid&key&out_trade_no → {"code":1,"status":1,...}
//   - notify:    GET/POST notify_url with pid,trade_no,out_trade_no,type,name,money,trade_status,sign,sign_type; reply "success"
// Sign: sort params by key, drop sign/sign_type/empty values, join k=v with &, append key, md5 lowercase hex.

import (
	"context"
	"crypto/md5"
	"crypto/subtle"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"sort"
	"strings"
	"time"
)

var EPayMethods = []string{"alipay", "wxpay", "qqpay"}

func IsEPayMethod(m string) bool {
	for _, x := range EPayMethods {
		if x == m {
			return true
		}
	}
	return false
}

// EPaySign computes the EPay MD5 signature.
func EPaySign(params map[string]string, key string) string {
	keys := make([]string, 0, len(params))
	for k, v := range params {
		if k == "sign" || k == "sign_type" || v == "" {
			continue
		}
		keys = append(keys, k)
	}
	sort.Strings(keys)
	var b strings.Builder
	for i, k := range keys {
		if i > 0 {
			b.WriteByte('&')
		}
		b.WriteString(k)
		b.WriteByte('=')
		b.WriteString(params[k])
	}
	b.WriteString(key)
	sum := md5.Sum([]byte(b.String()))
	return hex.EncodeToString(sum[:])
}

// EPayVerify checks the sign of a notify / return callback.
func EPayVerify(params map[string]string, key string) bool {
	got := strings.ToLower(strings.TrimSpace(params["sign"]))
	if got == "" || key == "" {
		return false
	}
	want := EPaySign(params, key)
	return subtle.ConstantTimeCompare([]byte(got), []byte(want)) == 1
}

func epayBase(cfg EPayConfig) string {
	u := strings.TrimSpace(cfg.APIURL)
	u = strings.TrimSuffix(u, "/submit.php")
	u = strings.TrimSuffix(u, "/mapi.php")
	return strings.TrimRight(u, "/")
}

func epayOrderParams(cfg EPayConfig, c *VasConfig, o *Order, notifyURL, returnURL, siteName string) map[string]string {
	p := map[string]string{
		"pid":          strings.TrimSpace(cfg.PID),
		"type":         o.Method,
		"out_trade_no": o.TradeNo,
		"notify_url":   notifyURL,
		"return_url":   returnURL,
		"name":         o.Name,
		"money":        FormatMoney(o.Amount, c.CurrencyUnit),
	}
	if siteName != "" {
		p["sitename"] = siteName
	}
	return p
}

// EPaySubmitURL builds the page-jump payment URL.
func EPaySubmitURL(c *VasConfig, o *Order, notifyURL, returnURL, siteName string) string {
	p := epayOrderParams(c.EPay, c, o, notifyURL, returnURL, siteName)
	p["sign"] = EPaySign(p, c.EPay.Key)
	p["sign_type"] = "MD5"
	q := url.Values{}
	for k, v := range p {
		q.Set(k, v)
	}
	return epayBase(c.EPay) + "/submit.php?" + q.Encode()
}

var epayHTTP = &http.Client{Timeout: 15 * time.Second}

// EPayMapi creates the order through mapi.php and returns the URL to send the
// user to, or a QR code content when the gateway only gives one.
func EPayMapi(ctx context.Context, c *VasConfig, o *Order, notifyURL, returnURL, siteName, clientIP, device string) (payURL, qrcode string, err error) {
	p := epayOrderParams(c.EPay, c, o, notifyURL, returnURL, siteName)
	p["clientip"] = clientIP
	if device == "" {
		device = "pc"
	}
	p["device"] = device
	p["sign"] = EPaySign(p, c.EPay.Key)
	p["sign_type"] = "MD5"
	form := url.Values{}
	for k, v := range p {
		form.Set(k, v)
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, epayBase(c.EPay)+"/mapi.php", strings.NewReader(form.Encode()))
	if err != nil {
		return "", "", err
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	resp, err := epayHTTP.Do(req)
	if err != nil {
		return "", "", err
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	var r struct {
		Code      json.Number `json:"code"`
		Msg       string      `json:"msg"`
		PayURL    string      `json:"payurl"`
		QRCode    string      `json:"qrcode"`
		URLScheme string      `json:"urlscheme"`
	}
	if err := json.Unmarshal(body, &r); err != nil {
		return "", "", fmt.Errorf("invalid mapi response: %s", truncStr(string(body), 200))
	}
	if r.Code.String() != "1" {
		return "", "", fmt.Errorf("payment gateway refused the order: %s", r.Msg)
	}
	if r.PayURL != "" {
		return r.PayURL, "", nil
	}
	if r.QRCode != "" {
		return "", r.QRCode, nil
	}
	if r.URLScheme != "" {
		return r.URLScheme, "", nil
	}
	return "", "", fmt.Errorf("payment gateway returned no payment URL")
}

func truncStr(v string, n int) string { return trunc(v, n) }

// EPayQuery asks the gateway whether an order was paid (api.php?act=order).
func EPayQuery(ctx context.Context, c *VasConfig, tradeNo string) (paid bool, providerTradeNo, money string, err error) {
	q := url.Values{"act": {"order"}, "pid": {strings.TrimSpace(c.EPay.PID)}, "key": {c.EPay.Key}, "out_trade_no": {tradeNo}}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, epayBase(c.EPay)+"/api.php?"+q.Encode(), nil)
	if err != nil {
		return false, "", "", err
	}
	resp, err := epayHTTP.Do(req)
	if err != nil {
		return false, "", "", err
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	var r struct {
		Code       json.Number `json:"code"`
		Status     json.Number `json:"status"`
		TradeNo    string      `json:"trade_no"`
		OutTradeNo string      `json:"out_trade_no"`
		Money      string      `json:"money"`
		PID        json.Number `json:"pid"`
	}
	if err := json.Unmarshal(body, &r); err != nil {
		return false, "", "", fmt.Errorf("invalid query response")
	}
	if r.Code.String() != "1" || r.OutTradeNo != tradeNo {
		return false, "", "", nil
	}
	if r.PID.String() != "" && r.PID.String() != strings.TrimSpace(c.EPay.PID) {
		return false, "", "", fmt.Errorf("pid mismatch")
	}
	return r.Status.String() == "1", r.TradeNo, r.Money, nil
}

// EPayCallbackResult is the outcome of a notify / return callback.
type EPayCallbackResult struct {
	Order *Order
	Newly bool
}

// HandleEPayCallback verifies a callback and marks the order paid. It is safe
// to call repeatedly with the same parameters.
func HandleEPayCallback(ctx context.Context, c *VasConfig, params map[string]string) (*EPayCallbackResult, error) {
	if !c.EPay.Usable() {
		return nil, fmt.Errorf("epay is not configured")
	}
	if !EPayVerify(params, c.EPay.Key) {
		return nil, fmt.Errorf("invalid sign")
	}
	if strings.TrimSpace(params["pid"]) != strings.TrimSpace(c.EPay.PID) {
		return nil, fmt.Errorf("pid mismatch")
	}
	if params["trade_status"] != "TRADE_SUCCESS" {
		return nil, fmt.Errorf("trade not successful: %s", params["trade_status"])
	}
	o, err := GetOrder(ctx, params["out_trade_no"])
	if err != nil {
		return nil, err
	}
	if !IsEPayMethod(o.Method) || o.Currency == CurrencyPoints {
		return nil, fmt.Errorf("order is not an epay order")
	}
	paid, ok := ParseMoney(params["money"], c.CurrencyUnit)
	if !ok || paid != o.Amount {
		Record(ctx, AuditFulfillFailed, o.UserID, o.TradeNo, map[string]any{"payment_id": o.ID, "reason": "amount mismatch", "money": params["money"]})
		return nil, fmt.Errorf("amount mismatch")
	}
	o, newly, err := MarkPaid(ctx, o.TradeNo, params["trade_no"])
	if err != nil {
		return &EPayCallbackResult{Order: o}, err
	}
	return &EPayCallbackResult{Order: o, Newly: newly}, nil
}
