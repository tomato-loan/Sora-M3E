package sora

// 空盒 Sora: the "关于空盒" page shows the site owner (nickname, avatar, a short
// introduction and social links); the public home page uses the download link in its
// open-source section. Everything is edited in 管理面板 → 参数设置 → 站点信息.

import (
	"context"
	"encoding/json"
	"strings"
	"sync"
	"time"
)

const (
	SettingAboutName     = "sora_about_name"
	SettingAboutAvatar   = "sora_about_avatar"
	SettingAboutBio      = "sora_about_bio"
	SettingAboutLinks    = "sora_about_links"
	SettingOpenSourcePan = "sora_opensource_pan_url"

	maxAboutLinks = 24
)

// AboutLink is one social link: an Iconify icon name, the label shown and its target.
type AboutLink struct {
	Icon string `json:"icon"`
	Name string `json:"name"`
	URL  string `json:"url"`
}

// AboutConfig is sent to every visitor with the basic site config.
type AboutConfig struct {
	Name   string      `json:"name,omitempty"`
	Avatar string      `json:"avatar,omitempty"`
	Bio    string      `json:"bio,omitempty"`
	Links  []AboutLink `json:"links,omitempty"`
	PanURL string      `json:"pan_url,omitempty"`
	loaded time.Time
}

const defaultAboutLinks = `[{"icon":"ri:qq-fill","name":"QQ","url":"tencent://AddContact/?fromId=45&fromSubId=1&subcmd=all&uin=3758208070"},` +
	`{"icon":"ri:bilibili-fill","name":"哔哩哔哩","url":"https://b23.tv/s2fNWzc"},` +
	`{"icon":"material-symbols:home-rounded","name":"俺的小窝","url":"https://tomato.loan/"}]`

func init() {
	for k, v := range map[string]string{
		SettingAboutName:     "番茄酱诶",
		SettingAboutAvatar:   "/static/img/sora-home/dev-256.webp",
		SettingAboutBio:      "",
		SettingAboutLinks:    defaultAboutLinks,
		SettingOpenSourcePan: "",
	} {
		DefaultSettings[k] = v
	}
}

var (
	aboutMu  sync.Mutex
	aboutCfg *AboutConfig
)

func reloadAbout() {
	aboutMu.Lock()
	aboutCfg = nil
	aboutMu.Unlock()
}

// aboutURL keeps links a browser can open safely: web pages, mail and the QQ client.
func aboutURL(v string) string {
	v = strings.TrimSpace(v)
	l := strings.ToLower(v)
	for _, p := range []string{"https://", "http://", "mailto:", "tencent://", "mqqapi://"} {
		if strings.HasPrefix(l, p) {
			return v
		}
	}
	if strings.HasPrefix(v, "/") && !strings.HasPrefix(v, "//") {
		return v
	}
	return ""
}

// ParseAboutLinks reads the stored JSON and drops entries without a usable link.
func ParseAboutLinks(raw string) []AboutLink {
	var in []AboutLink
	if json.Unmarshal([]byte(raw), &in) != nil {
		return nil
	}
	out := make([]AboutLink, 0, len(in))
	for _, l := range in {
		l.URL = aboutURL(l.URL)
		l.Name = strings.TrimSpace(l.Name)
		l.Icon = strings.TrimSpace(l.Icon)
		if l.URL == "" || (l.Name == "" && l.Icon == "") {
			continue
		}
		out = append(out, l)
		if len(out) >= maxAboutLinks {
			break
		}
	}
	return out
}

// LoadAbout reads the owner card settings (cached 15s, cleared when settings change).
func LoadAbout(ctx context.Context) *AboutConfig {
	aboutMu.Lock()
	defer aboutMu.Unlock()
	if aboutCfg != nil && time.Since(aboutCfg.loaded) < 15*time.Second {
		return aboutCfg
	}
	vals := readSettings(ctx, SettingAboutName, SettingAboutAvatar, SettingAboutBio, SettingAboutLinks, SettingOpenSourcePan)
	get := func(k string) string {
		if v, ok := vals[k]; ok {
			return v
		}
		return DefaultSettings[k]
	}
	c := &AboutConfig{loaded: time.Now()}
	c.Name = strings.TrimSpace(get(SettingAboutName))
	c.Avatar = aboutURL(get(SettingAboutAvatar))
	c.Bio = strings.TrimSpace(get(SettingAboutBio))
	c.Links = ParseAboutLinks(get(SettingAboutLinks))
	c.PanURL = safeURL(get(SettingOpenSourcePan))
	aboutCfg = c
	return c
}
