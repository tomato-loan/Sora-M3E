package sora

// 空盒 Sora: third-party sign-in (第三方登录): generic OpenID Connect, GitHub OAuth
// and QQ 互联. Provider settings live in the settings table (sora_sso_*), the
// account bindings in sora_sso_bindings (see sso_store.go).

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"slices"
	"strconv"
	"strings"
	"sync"
	"time"
)

const (
	SSOOIDC   = "oidc"
	SSOGitHub = "github"
	SSOQQ     = "qq"

	SettingSSOAutoSignup = "sora_sso_auto_signup"

	DefaultGitHubAuthURL  = "https://github.com/login/oauth/authorize"
	DefaultGitHubTokenURL = "https://github.com/login/oauth/access_token"
	DefaultGitHubAPI      = "https://api.github.com"
	DefaultQQEndpoint     = "https://graph.qq.com"
)

// SSOProviders in display order.
var SSOProviders = []string{SSOOIDC, SSOGitHub, SSOQQ}

var ssoDefaults = map[string]string{
	SettingSSOAutoSignup: "0",

	"sora_sso_oidc_enabled":       "0",
	"sora_sso_oidc_name":          "SSO",
	"sora_sso_oidc_icon":          "",
	"sora_sso_oidc_wellknown":     "",
	"sora_sso_oidc_auth_url":      "",
	"sora_sso_oidc_token_url":     "",
	"sora_sso_oidc_userinfo_url":  "",
	"sora_sso_oidc_client_id":     "",
	"sora_sso_oidc_client_secret": "",
	"sora_sso_oidc_scopes":        "",
	"sora_sso_oidc_auth_method":   "auto",
	"sora_sso_oidc_pkce":          "1",

	"sora_sso_github_enabled":       "0",
	"sora_sso_github_client_id":     "",
	"sora_sso_github_client_secret": "",
	"sora_sso_github_auth_url":      DefaultGitHubAuthURL,
	"sora_sso_github_token_url":     DefaultGitHubTokenURL,
	"sora_sso_github_api_url":       DefaultGitHubAPI,

	"sora_sso_qq_enabled":  "0",
	"sora_sso_qq_app_id":   "",
	"sora_sso_qq_app_key":  "",
	"sora_sso_qq_endpoint": DefaultQQEndpoint,
}

func init() {
	for k, v := range ssoDefaults {
		DefaultSettings[k] = v
	}
}

// SSOConfig is one provider's configuration.
type SSOConfig struct {
	Provider     string
	Enabled      bool
	Name         string
	Icon         string
	ClientID     string
	ClientSecret string
	AuthURL      string
	TokenURL     string
	UserInfoURL  string // OIDC userinfo endpoint
	APIBase      string // GitHub API base / QQ endpoint base
	Wellknown    string
	Scopes       []string
	AuthMethod   string // OIDC token endpoint auth: auto | basic | post
	PKCE         bool

	issuer      string
	authMethods []string
}

// SSOIdentity is what a provider tells us about the signed-in person.
type SSOIdentity struct {
	Provider      string `json:"provider"`
	Subject       string `json:"subject"`
	Email         string `json:"email,omitempty"`
	EmailVerified bool   `json:"email_verified,omitempty"`
	Name          string `json:"name,omitempty"`
	Avatar        string `json:"avatar,omitempty"`
}

// SSOAuthRequest carries the per-login secrets kept server side.
type SSOAuthRequest struct {
	State       string `json:"state"`
	Verifier    string `json:"verifier,omitempty"`
	Nonce       string `json:"nonce,omitempty"`
	RedirectURI string `json:"redirect_uri"`
}

func boolSetting(v string) bool { return v == "1" || v == "true" }

func settingOr(vals map[string]string, k string) string {
	if v, ok := vals[k]; ok {
		return strings.TrimSpace(v)
	}
	return ssoDefaults[k]
}

// SSOAutoSignup reports whether unknown identities may create an account.
func SSOAutoSignup(ctx context.Context) bool {
	return boolSetting(settingOr(readSettings(ctx, SettingSSOAutoSignup), SettingSSOAutoSignup))
}

// LoadSSOConfig reads a provider's settings.
func LoadSSOConfig(ctx context.Context, provider string) (*SSOConfig, error) {
	if !slices.Contains(SSOProviders, provider) {
		return nil, fmt.Errorf("unknown provider %q", provider)
	}
	names := []string{}
	prefix := "sora_sso_" + provider + "_"
	for k := range ssoDefaults {
		if strings.HasPrefix(k, prefix) {
			names = append(names, k)
		}
	}
	vals := readSettings(ctx, names...)
	g := func(k string) string { return settingOr(vals, prefix+k) }
	cfg := &SSOConfig{Provider: provider, Enabled: boolSetting(g("enabled"))}
	switch provider {
	case SSOOIDC:
		cfg.Name = g("name")
		if cfg.Name == "" {
			cfg.Name = "SSO"
		}
		cfg.Icon = g("icon")
		cfg.ClientID, cfg.ClientSecret = g("client_id"), g("client_secret")
		cfg.Wellknown = g("wellknown")
		cfg.AuthURL, cfg.TokenURL, cfg.UserInfoURL = g("auth_url"), g("token_url"), g("userinfo_url")
		cfg.AuthMethod = g("auth_method")
		cfg.PKCE = boolSetting(g("pkce"))
		cfg.Scopes = []string{"openid", "email", "profile"}
		for _, sc := range strings.FieldsFunc(g("scopes"), func(r rune) bool { return r == ',' || r == ' ' }) {
			if sc = strings.TrimSpace(sc); sc != "" && !slices.Contains(cfg.Scopes, sc) {
				cfg.Scopes = append(cfg.Scopes, sc)
			}
		}
	case SSOGitHub:
		cfg.Name = "GitHub"
		cfg.ClientID, cfg.ClientSecret = g("client_id"), g("client_secret")
		cfg.AuthURL, cfg.TokenURL, cfg.APIBase = g("auth_url"), g("token_url"), strings.TrimRight(g("api_url"), "/")
		if cfg.AuthURL == "" {
			cfg.AuthURL = DefaultGitHubAuthURL
		}
		if cfg.TokenURL == "" {
			cfg.TokenURL = DefaultGitHubTokenURL
		}
		if cfg.APIBase == "" {
			cfg.APIBase = DefaultGitHubAPI
		}
		cfg.Scopes = []string{"read:user", "user:email"}
		cfg.PKCE = true
	case SSOQQ:
		cfg.Name = "QQ"
		cfg.ClientID, cfg.ClientSecret = g("app_id"), g("app_key")
		cfg.APIBase = strings.TrimRight(g("endpoint"), "/")
		if cfg.APIBase == "" {
			cfg.APIBase = DefaultQQEndpoint
		}
		cfg.Scopes = []string{"get_user_info"}
	}
	return cfg, nil
}

// Usable reports whether the provider is enabled and has credentials.
func (cfg *SSOConfig) Usable() bool {
	return cfg.Enabled && cfg.ClientID != "" && cfg.ClientSecret != "" &&
		(cfg.Provider != SSOOIDC || cfg.Wellknown != "" || (cfg.AuthURL != "" && cfg.TokenURL != ""))
}

var ssoHTTP = &http.Client{Timeout: 15 * time.Second}

// SetSSOHTTPClient replaces the HTTP client (tests).
func SetSSOHTTPClient(c *http.Client) { ssoHTTP = c }

func RandomToken(n int) string {
	b := make([]byte, n)
	_, _ = rand.Read(b)
	return base64.RawURLEncoding.EncodeToString(b)
}

// PKCEChallenge returns the S256 code challenge for a verifier.
func PKCEChallenge(verifier string) string {
	h := sha256.Sum256([]byte(verifier))
	return base64.RawURLEncoding.EncodeToString(h[:])
}

// ---------- OIDC discovery ----------

type OIDCDiscovery struct {
	Issuer                            string   `json:"issuer"`
	AuthorizationEndpoint             string   `json:"authorization_endpoint"`
	TokenEndpoint                     string   `json:"token_endpoint"`
	UserinfoEndpoint                  string   `json:"userinfo_endpoint"`
	TokenEndpointAuthMethodsSupported []string `json:"token_endpoint_auth_methods_supported,omitempty"`
	CodeChallengeMethodsSupported     []string `json:"code_challenge_methods_supported,omitempty"`
}

type discoCacheEntry struct {
	d  *OIDCDiscovery
	at time.Time
}

var (
	discoMu    sync.Mutex
	discoCache = map[string]discoCacheEntry{}
)

// FetchOIDCDiscovery loads (and caches for 10 minutes) an OpenID discovery document.
func FetchOIDCDiscovery(ctx context.Context, wellknown string, noCache bool) (*OIDCDiscovery, error) {
	wellknown = strings.TrimSpace(wellknown)
	if !strings.Contains(wellknown, "/.well-known/") {
		wellknown = strings.TrimRight(wellknown, "/") + "/.well-known/openid-configuration"
	}
	if !noCache {
		discoMu.Lock()
		e, ok := discoCache[wellknown]
		discoMu.Unlock()
		if ok && time.Since(e.at) < 10*time.Minute {
			return e.d, nil
		}
	}
	body, _, err := ssoDo(ctx, http.MethodGet, wellknown, nil, nil)
	if err != nil {
		return nil, fmt.Errorf("fetch discovery document: %w", err)
	}
	d := &OIDCDiscovery{}
	if err := json.Unmarshal(body, d); err != nil {
		return nil, fmt.Errorf("parse discovery document: %w", err)
	}
	if d.AuthorizationEndpoint == "" || d.TokenEndpoint == "" {
		return nil, errors.New("discovery document has no authorization/token endpoint")
	}
	discoMu.Lock()
	discoCache[wellknown] = discoCacheEntry{d: d, at: time.Now()}
	discoMu.Unlock()
	return d, nil
}

func (cfg *SSOConfig) resolve(ctx context.Context) error {
	if cfg.Provider != SSOOIDC || cfg.Wellknown == "" {
		return nil
	}
	d, err := FetchOIDCDiscovery(ctx, cfg.Wellknown, false)
	if err != nil {
		if cfg.AuthURL != "" && cfg.TokenURL != "" {
			return nil // manual endpoints still work
		}
		return err
	}
	if cfg.AuthURL == "" {
		cfg.AuthURL = d.AuthorizationEndpoint
	}
	if cfg.TokenURL == "" {
		cfg.TokenURL = d.TokenEndpoint
	}
	if cfg.UserInfoURL == "" {
		cfg.UserInfoURL = d.UserinfoEndpoint
	}
	cfg.issuer = d.Issuer
	cfg.authMethods = d.TokenEndpointAuthMethodsSupported
	return nil
}

// NewAuthRequest creates state / PKCE verifier / nonce for one sign-in.
func (cfg *SSOConfig) NewAuthRequest(redirectURI string) *SSOAuthRequest {
	r := &SSOAuthRequest{State: RandomToken(24), RedirectURI: redirectURI}
	if cfg.PKCE {
		r.Verifier = RandomToken(48)
	}
	if cfg.Provider == SSOOIDC {
		r.Nonce = RandomToken(18)
	}
	return r
}

// AuthCodeURL is where the browser is sent to sign in at the provider.
func (cfg *SSOConfig) AuthCodeURL(ctx context.Context, r *SSOAuthRequest) (string, error) {
	if err := cfg.resolve(ctx); err != nil {
		return "", err
	}
	var base string
	q := url.Values{}
	switch cfg.Provider {
	case SSOQQ:
		base = cfg.APIBase + "/oauth2.0/authorize"
		q.Set("response_type", "code")
		q.Set("client_id", cfg.ClientID)
		q.Set("redirect_uri", r.RedirectURI)
		q.Set("state", r.State)
		q.Set("scope", strings.Join(cfg.Scopes, ","))
	case SSOGitHub:
		base = cfg.AuthURL
		q.Set("client_id", cfg.ClientID)
		q.Set("redirect_uri", r.RedirectURI)
		q.Set("scope", strings.Join(cfg.Scopes, " "))
		q.Set("state", r.State)
		q.Set("allow_signup", "true")
	default:
		base = cfg.AuthURL
		q.Set("response_type", "code")
		q.Set("client_id", cfg.ClientID)
		q.Set("redirect_uri", r.RedirectURI)
		q.Set("scope", strings.Join(cfg.Scopes, " "))
		q.Set("state", r.State)
		if r.Nonce != "" {
			q.Set("nonce", r.Nonce)
		}
	}
	if r.Verifier != "" {
		q.Set("code_challenge", PKCEChallenge(r.Verifier))
		q.Set("code_challenge_method", "S256")
	}
	if base == "" {
		return "", errors.New("authorization endpoint is not configured")
	}
	sep := "?"
	if strings.Contains(base, "?") {
		sep = "&"
	}
	return base + sep + q.Encode(), nil
}

// Exchange trades the authorization code for the user's identity.
func (cfg *SSOConfig) Exchange(ctx context.Context, code string, r *SSOAuthRequest) (*SSOIdentity, error) {
	if code == "" {
		return nil, errors.New("missing authorization code")
	}
	if err := cfg.resolve(ctx); err != nil {
		return nil, err
	}
	var (
		id  *SSOIdentity
		err error
	)
	switch cfg.Provider {
	case SSOGitHub:
		id, err = cfg.exchangeGitHub(ctx, code, r)
	case SSOQQ:
		id, err = cfg.exchangeQQ(ctx, code, r)
	default:
		id, err = cfg.exchangeOIDC(ctx, code, r)
	}
	if err != nil {
		return nil, err
	}
	id.Provider = cfg.Provider
	if id.Subject == "" {
		return nil, errors.New("provider returned no user identifier")
	}
	id.Email = strings.ToLower(strings.TrimSpace(id.Email))
	id.Name = strings.TrimSpace(id.Name)
	return id, nil
}

// ---------- HTTP helpers ----------

type ssoHTTPError struct {
	Status int
	Body   string
}

func (e *ssoHTTPError) Error() string {
	return fmt.Sprintf("provider returned HTTP %d: %s", e.Status, trunc(e.Body, 300))
}

func ssoDo(ctx context.Context, method, u string, body io.Reader, hdr map[string]string, basic ...string) ([]byte, int, error) {
	req, err := http.NewRequestWithContext(ctx, method, u, body)
	if err != nil {
		return nil, 0, err
	}
	req.Header.Set("User-Agent", "Cloudreve-Sora-SSO/1.0")
	req.Header.Set("Accept", "application/json")
	for k, v := range hdr {
		req.Header.Set(k, v)
	}
	if len(basic) == 2 {
		req.SetBasicAuth(url.QueryEscape(basic[0]), url.QueryEscape(basic[1]))
	}
	resp, err := ssoHTTP.Do(req)
	if err != nil {
		return nil, 0, err
	}
	defer resp.Body.Close()
	b, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		return nil, resp.StatusCode, err
	}
	if resp.StatusCode >= 400 {
		return b, resp.StatusCode, &ssoHTTPError{Status: resp.StatusCode, Body: string(b)}
	}
	return b, resp.StatusCode, nil
}

// looseJSON parses JSON, JSONP ("callback( {...} );") or a form-encoded body
// (QQ's legacy formats) into a map.
func looseJSON(b []byte) (map[string]any, error) {
	s := strings.TrimSpace(string(b))
	if strings.HasPrefix(s, "callback") {
		if i, j := strings.Index(s, "("), strings.LastIndex(s, ")"); i >= 0 && j > i {
			s = strings.TrimSpace(s[i+1 : j])
		}
	}
	m := map[string]any{}
	if strings.HasPrefix(s, "{") {
		d := json.NewDecoder(strings.NewReader(s))
		d.UseNumber()
		if err := d.Decode(&m); err != nil {
			return nil, err
		}
		return m, nil
	}
	v, err := url.ParseQuery(s)
	if err != nil || len(v) == 0 || !strings.Contains(s, "=") || strings.ContainsAny(s, "<> \n") {
		return nil, fmt.Errorf("unrecognized response: %s", trunc(s, 200))
	}
	for k := range v {
		m[k] = v.Get(k)
	}
	return m, nil
}

func mstr(m map[string]any, k string) string {
	switch v := m[k].(type) {
	case string:
		return v
	case json.Number:
		return v.String()
	case float64:
		return strconv.FormatFloat(v, 'f', -1, 64)
	case bool:
		return strconv.FormatBool(v)
	}
	return ""
}

func mbool(m map[string]any, k string) bool {
	switch v := m[k].(type) {
	case bool:
		return v
	case string:
		return v == "true" || v == "1"
	}
	return false
}

func providerError(m map[string]any) error {
	if e := mstr(m, "error"); e != "" && e != "0" {
		if d := mstr(m, "error_description"); d != "" {
			return fmt.Errorf("%s: %s", e, d)
		}
		return errors.New(e)
	}
	return nil
}

// ---------- OIDC ----------

func (cfg *SSOConfig) oidcAuthMethod() string {
	switch cfg.AuthMethod {
	case "basic", "post":
		return cfg.AuthMethod
	}
	if len(cfg.authMethods) > 0 && !slices.Contains(cfg.authMethods, "client_secret_basic") &&
		slices.Contains(cfg.authMethods, "client_secret_post") {
		return "post"
	}
	return "basic"
}

// DecodeJWTClaims returns the (unverified) claims of a JWT. The ID token is
// received straight from the token endpoint over TLS with our client
// credentials (OIDC Core 3.1.3.7), so we validate its claims, not a signature.
func DecodeJWTClaims(tok string) (map[string]any, error) {
	parts := strings.Split(tok, ".")
	if len(parts) < 2 {
		return nil, errors.New("malformed id_token")
	}
	raw, err := base64.RawURLEncoding.DecodeString(strings.TrimRight(parts[1], "="))
	if err != nil {
		return nil, fmt.Errorf("malformed id_token: %w", err)
	}
	m := map[string]any{}
	d := json.NewDecoder(strings.NewReader(string(raw)))
	d.UseNumber()
	if err := d.Decode(&m); err != nil {
		return nil, fmt.Errorf("malformed id_token: %w", err)
	}
	return m, nil
}

func audContains(m map[string]any, clientID string) bool {
	switch v := m["aud"].(type) {
	case string:
		return v == clientID
	case []any:
		for _, a := range v {
			if s, ok := a.(string); ok && s == clientID {
				return true
			}
		}
	}
	return false
}

func (cfg *SSOConfig) exchangeOIDC(ctx context.Context, code string, r *SSOAuthRequest) (*SSOIdentity, error) {
	form := url.Values{}
	form.Set("grant_type", "authorization_code")
	form.Set("code", code)
	form.Set("redirect_uri", r.RedirectURI)
	if r.Verifier != "" {
		form.Set("code_verifier", r.Verifier)
	}
	var basic []string
	if cfg.oidcAuthMethod() == "post" {
		form.Set("client_id", cfg.ClientID)
		form.Set("client_secret", cfg.ClientSecret)
	} else {
		basic = []string{cfg.ClientID, cfg.ClientSecret}
	}
	b, _, err := ssoDo(ctx, http.MethodPost, cfg.TokenURL, strings.NewReader(form.Encode()),
		map[string]string{"Content-Type": "application/x-www-form-urlencoded"}, basic...)
	if err != nil {
		return nil, fmt.Errorf("token request failed: %w", err)
	}
	tok, err := looseJSON(b)
	if err != nil {
		return nil, fmt.Errorf("token response: %w", err)
	}
	if err := providerError(tok); err != nil {
		return nil, err
	}
	id := &SSOIdentity{}
	claims := map[string]any{}
	if idt := mstr(tok, "id_token"); idt != "" {
		if claims, err = DecodeJWTClaims(idt); err != nil {
			return nil, err
		}
		if !audContains(claims, cfg.ClientID) {
			return nil, errors.New("id_token audience mismatch")
		}
		if cfg.issuer != "" && mstr(claims, "iss") != "" && strings.TrimRight(mstr(claims, "iss"), "/") != strings.TrimRight(cfg.issuer, "/") {
			return nil, errors.New("id_token issuer mismatch")
		}
		if n := mstr(claims, "nonce"); n != "" && n != r.Nonce {
			return nil, errors.New("id_token nonce mismatch")
		}
		if exp, err := strconv.ParseFloat(mstr(claims, "exp"), 64); err == nil && exp > 0 && time.Now().Unix() > int64(exp)+300 {
			return nil, errors.New("id_token expired")
		}
		id.Subject = mstr(claims, "sub")
	}
	if at := mstr(tok, "access_token"); at != "" && cfg.UserInfoURL != "" {
		ub, _, uerr := ssoDo(ctx, http.MethodGet, cfg.UserInfoURL, nil, map[string]string{"Authorization": "Bearer " + at})
		if uerr == nil {
			if info, perr := looseJSON(ub); perr == nil {
				if id.Subject != "" && mstr(info, "sub") != "" && mstr(info, "sub") != id.Subject {
					return nil, errors.New("userinfo subject mismatch")
				}
				for k, v := range info {
					if _, ok := claims[k]; !ok || k == "email" || k == "email_verified" || k == "name" || k == "picture" {
						claims[k] = v
					}
				}
			}
		} else if id.Subject == "" {
			return nil, fmt.Errorf("userinfo request failed: %w", uerr)
		}
	}
	if id.Subject == "" {
		id.Subject = mstr(claims, "sub")
	}
	id.Email = mstr(claims, "email")
	id.EmailVerified = mbool(claims, "email_verified")
	for _, k := range []string{"name", "preferred_username", "nickname", "username"} {
		if v := mstr(claims, k); v != "" {
			id.Name = v
			break
		}
	}
	id.Avatar = mstr(claims, "picture")
	return id, nil
}

// ---------- GitHub ----------

func (cfg *SSOConfig) exchangeGitHub(ctx context.Context, code string, r *SSOAuthRequest) (*SSOIdentity, error) {
	form := url.Values{}
	form.Set("client_id", cfg.ClientID)
	form.Set("client_secret", cfg.ClientSecret)
	form.Set("code", code)
	form.Set("redirect_uri", r.RedirectURI)
	if r.Verifier != "" {
		form.Set("code_verifier", r.Verifier)
	}
	b, _, err := ssoDo(ctx, http.MethodPost, cfg.TokenURL, strings.NewReader(form.Encode()),
		map[string]string{"Content-Type": "application/x-www-form-urlencoded"})
	if err != nil {
		return nil, fmt.Errorf("token request failed: %w", err)
	}
	tok, err := looseJSON(b)
	if err != nil {
		return nil, fmt.Errorf("token response: %w", err)
	}
	if err := providerError(tok); err != nil {
		return nil, err
	}
	at := mstr(tok, "access_token")
	if at == "" {
		return nil, errors.New("no access_token in GitHub response")
	}
	hdr := map[string]string{"Authorization": "Bearer " + at, "Accept": "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28"}
	ub, _, err := ssoDo(ctx, http.MethodGet, cfg.APIBase+"/user", nil, hdr)
	if err != nil {
		return nil, fmt.Errorf("GitHub user request failed: %w", err)
	}
	u, err := looseJSON(ub)
	if err != nil {
		return nil, err
	}
	id := &SSOIdentity{Subject: mstr(u, "id"), Avatar: mstr(u, "avatar_url")}
	id.Name = mstr(u, "name")
	if id.Name == "" {
		id.Name = mstr(u, "login")
	}
	// Only a verified address from /user/emails counts as the account email.
	if eb, _, err := ssoDo(ctx, http.MethodGet, cfg.APIBase+"/user/emails", nil, hdr); err == nil {
		var emails []struct {
			Email    string `json:"email"`
			Primary  bool   `json:"primary"`
			Verified bool   `json:"verified"`
		}
		if json.Unmarshal(eb, &emails) == nil {
			for _, e := range emails {
				if e.Verified && (e.Primary || id.Email == "") {
					id.Email, id.EmailVerified = e.Email, true
				}
			}
		}
	}
	return id, nil
}

// ---------- QQ 互联 ----------

func (cfg *SSOConfig) exchangeQQ(ctx context.Context, code string, r *SSOAuthRequest) (*SSOIdentity, error) {
	q := url.Values{}
	q.Set("grant_type", "authorization_code")
	q.Set("client_id", cfg.ClientID)
	q.Set("client_secret", cfg.ClientSecret)
	q.Set("code", code)
	q.Set("redirect_uri", r.RedirectURI)
	q.Set("fmt", "json")
	b, _, err := ssoDo(ctx, http.MethodGet, cfg.APIBase+"/oauth2.0/token?"+q.Encode(), nil, nil)
	if err != nil {
		return nil, fmt.Errorf("QQ token request failed: %w", err)
	}
	tok, err := looseJSON(b)
	if err != nil {
		return nil, fmt.Errorf("QQ token response: %w", err)
	}
	if err := providerError(tok); err != nil {
		return nil, err
	}
	at := mstr(tok, "access_token")
	if at == "" {
		return nil, errors.New("no access_token in QQ response")
	}
	mq := url.Values{}
	mq.Set("access_token", at)
	mq.Set("fmt", "json")
	mb, _, err := ssoDo(ctx, http.MethodGet, cfg.APIBase+"/oauth2.0/me?"+mq.Encode(), nil, nil)
	if err != nil {
		return nil, fmt.Errorf("QQ openid request failed: %w", err)
	}
	me, err := looseJSON(mb)
	if err != nil {
		return nil, fmt.Errorf("QQ openid response: %w", err)
	}
	if err := providerError(me); err != nil {
		return nil, err
	}
	if cid := mstr(me, "client_id"); cid != "" && cid != cfg.ClientID {
		return nil, errors.New("QQ openid belongs to another app")
	}
	id := &SSOIdentity{Subject: mstr(me, "openid")}
	if id.Subject == "" {
		return nil, errors.New("no openid in QQ response")
	}
	iq := url.Values{}
	iq.Set("access_token", at)
	iq.Set("oauth_consumer_key", cfg.ClientID)
	iq.Set("openid", id.Subject)
	if ib, _, err := ssoDo(ctx, http.MethodGet, cfg.APIBase+"/user/get_user_info?"+iq.Encode(), nil, nil); err == nil {
		if info, err := looseJSON(ib); err == nil && (mstr(info, "ret") == "0" || mstr(info, "ret") == "") {
			id.Name = mstr(info, "nickname")
			for _, k := range []string{"figureurl_qq_2", "figureurl_qq_1", "figureurl_2", "figureurl_qq"} {
				if v := mstr(info, k); v != "" {
					id.Avatar = v
					break
				}
			}
		}
	}
	return id, nil
}
