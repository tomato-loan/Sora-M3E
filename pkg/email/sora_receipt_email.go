package email

import (
	"context"
	"fmt"
	"html/template"
	"strings"

	"github.com/cloudreve/Cloudreve/v4/ent"
	"github.com/cloudreve/Cloudreve/v4/pkg/setting"
)

// 空盒 Sora: payment receipt (支付回执) email.

// ReceiptOrder holds the order fields usable as {{ .Order.* }} in the template.
type ReceiptOrder struct {
	Name    string
	TradeNo string
	Amount  string
	Method  string
	PaidAt  string
	Qty     int64
}

type ReceiptContext struct {
	*CommonContext
	User  *ent.User
	Url   string
	Order ReceiptOrder
}

func (c ReceiptContext) templateData() map[string]any {
	return map[string]any{
		"CommonContext": c.CommonContext.templateData(),
		"User":          c.User,
		"Url":           c.Url,
		"Order":         c.Order,
	}
}

// NewReceiptEmail renders the payment receipt email.
func NewReceiptEmail(ctx context.Context, settings setting.Provider, user *ent.User, url string, order ReceiptOrder) (string, string, error) {
	templates := settings.ReceiptEmailTemplate(ctx)
	if len(templates) == 0 {
		return "", "", fmt.Errorf("receipt email template not configured")
	}
	selected := selectTemplate(templates, user)
	data := ReceiptContext{CommonContext: commonContext(ctx, settings), User: user, Url: url, Order: order}.templateData()

	tmplTitle, err := template.New("receiptTitle").Parse(selected.Title)
	if err != nil {
		return "", "", fmt.Errorf("failed to parse email title: %w", err)
	}
	var resTitle strings.Builder
	if err := tmplTitle.Execute(&resTitle, data); err != nil {
		return "", "", fmt.Errorf("failed to execute email title: %w", err)
	}
	tmplBody, err := template.New("receiptBody").Parse(selected.Body)
	if err != nil {
		return "", "", fmt.Errorf("failed to parse email template: %w", err)
	}
	var resBody strings.Builder
	if err := tmplBody.Execute(&resBody, data); err != nil {
		return "", "", fmt.Errorf("failed to execute email template: %w", err)
	}
	return resTitle.String(), resBody.String(), nil
}
