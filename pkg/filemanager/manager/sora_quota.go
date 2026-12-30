package manager

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/cloudreve/Cloudreve/v4/ent/user"
	"github.com/cloudreve/Cloudreve/v4/pkg/email"
	"github.com/cloudreve/Cloudreve/v4/pkg/serializer"
)

// 空盒 Sora: quota exceeded email. Sent when an upload is rejected for
// insufficient capacity, at most once per user every 24 hours.
const soraQuotaMailKvPrefix = "sora_quota_mail_"

func (m *manager) soraNotifyQuota(ctx context.Context, err error) {
	if err == nil || m.stateless || m.user == nil || m.user.ID == 0 || m.user.Email == "" ||
		m.user.Status != user.StatusActive {
		return
	}

	var appErr serializer.AppError
	if !errors.As(err, &appErr) || appErr.Code != serializer.CodeInsufficientCapacity {
		return
	}

	key := fmt.Sprintf("%s%d", soraQuotaMailKvPrefix, m.user.ID)
	if _, ok := m.kv.Get(key); ok {
		return
	}
	_ = m.kv.Set(key, time.Now().Unix(), 86400)

	used, total := "", ""
	if capacity, err := m.Capacity(ctx); err == nil {
		used, total = soraHumanSize(capacity.Used), soraHumanSize(capacity.Total)
	}

	u := m.user
	dep := m.dep
	l := m.l
	go func() {
		bg := context.Background()
		settings := dep.SettingProvider()
		home := strings.TrimSuffix(settings.SiteURL(bg).String(), "/") + "/home"
		title, body, err := email.NewQuotaExceededEmail(bg, settings, u, home, used, total)
		if err != nil {
			l.Warning("空盒 Sora: failed to render quota exceeded email: %s", err)
			return
		}
		if err := dep.EmailClient(bg).Send(bg, u.Email, title, body); err != nil {
			l.Warning("空盒 Sora: failed to send quota exceeded email to user %d: %s", u.ID, err)
			return
		}
		l.Info("空盒 Sora: quota exceeded email sent to user %d", u.ID)
	}()
}

func soraHumanSize(b int64) string {
	units := []string{"B", "KB", "MB", "GB", "TB", "PB"}
	v := float64(b)
	i := 0
	for v >= 1024 && i < len(units)-1 {
		v /= 1024
		i++
	}
	if i == 0 {
		return fmt.Sprintf("%d B", b)
	}
	return fmt.Sprintf("%.2f %s", v, units[i])
}
