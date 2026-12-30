package email

import (
	"context"
	"fmt"
	"html/template"
	"strings"

	"github.com/cloudreve/Cloudreve/v4/ent"
	"github.com/cloudreve/Cloudreve/v4/pkg/setting"
)

// 空盒 Sora batch F: 超额提醒 (over-quota reminder) email, sent when a user goes
// over quota while the ban buffer period (封禁缓冲期) is enabled.
// Template vars: .User, .Url, .Used, .Total, .Deadline.

type OveruseContext struct {
	*CommonContext
	User     *ent.User
	Url      string
	Used     string
	Total    string
	Deadline string
}

func (c OveruseContext) templateData() map[string]any {
	return map[string]any{
		"CommonContext": c.CommonContext.templateData(),
		"User":          c.User,
		"Url":           c.Url,
		"Used":          c.Used,
		"Total":         c.Total,
		"Deadline":      c.Deadline,
	}
}

// NewOveruseEmail renders the over-quota reminder email.
func NewOveruseEmail(ctx context.Context, settings setting.Provider, user *ent.User, url, used, total, deadline string) (string, string, error) {
	templates := settings.OveruseEmailTemplate(ctx)
	if len(templates) == 0 {
		return "", "", fmt.Errorf("overuse email template not configured")
	}
	selected := selectTemplate(templates, user)
	data := OveruseContext{CommonContext: commonContext(ctx, settings), User: user, Url: url, Used: used, Total: total, Deadline: deadline}.templateData()
	tmplTitle, err := template.New("overuseTitle").Parse(selected.Title)
	if err != nil {
		return "", "", fmt.Errorf("failed to parse email title: %w", err)
	}
	var resTitle strings.Builder
	if err := tmplTitle.Execute(&resTitle, data); err != nil {
		return "", "", fmt.Errorf("failed to execute email title: %w", err)
	}
	tmplBody, err := template.New("overuseBody").Parse(selected.Body)
	if err != nil {
		return "", "", fmt.Errorf("failed to parse email template: %w", err)
	}
	var resBody strings.Builder
	if err := tmplBody.Execute(&resBody, data); err != nil {
		return "", "", fmt.Errorf("failed to execute email template: %w", err)
	}
	return resTitle.String(), resBody.String(), nil
}
