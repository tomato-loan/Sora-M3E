package sora

// 空盒 Sora: unit tests for third-party sign-in token / userinfo parsing
// against mocked GitHub, QQ 互联 and OIDC endpoints.

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"
)

func TestGitHubExchange(t *testing.T) {
	var gotVerifier string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/login/oauth/access_token":
			_ = r.ParseForm()
			if r.Form.Get("client_id") != "gid" || r.Form.Get("client_secret") != "gsec" || r.Form.Get("code") != "c1" {
				w.Write([]byte(`{"error":"bad_verification_code","error_description":"The code passed is incorrect or expired."}`))
				return
			}
			gotVerifier = r.Form.Get("code_verifier")
			w.Write([]byte(`{"access_token":"gho_x","token_type":"bearer","scope":"read:user,user:email"}`))
		case "/user":
			if r.Header.Get("Authorization") != "Bearer gho_x" {
				w.WriteHeader(401)
				return
			}
			w.Write([]byte(`{"login":"octocat","id":583231,"avatar_url":"https://avatars.githubusercontent.com/u/583231?v=4","name":"The Octocat","email":null}`))
		case "/user/emails":
			w.Write([]byte(`[{"email":"octo@unverified.dev","primary":false,"verified":false},{"email":"Octo@GitHub.com","primary":true,"verified":true}]`))
		default:
			w.WriteHeader(404)
		}
	}))
	defer srv.Close()
	cfg := &SSOConfig{Provider: SSOGitHub, Enabled: true, ClientID: "gid", ClientSecret: "gsec",
		AuthURL: srv.URL + "/login/oauth/authorize", TokenURL: srv.URL + "/login/oauth/access_token", APIBase: srv.URL,
		Scopes: []string{"read:user", "user:email"}, PKCE: true}
	req := cfg.NewAuthRequest("https://sora.example/session/sso/github")
	u, err := cfg.AuthCodeURL(context.Background(), req)
	if err != nil || !strings.Contains(u, "code_challenge=") || !strings.Contains(u, "state="+req.State) {
		t.Fatalf("auth url %s %v", u, err)
	}
	id, err := cfg.Exchange(context.Background(), "c1", req)
	if err != nil {
		t.Fatal(err)
	}
	if id.Subject != "583231" || id.Name != "The Octocat" || id.Email != "octo@github.com" || !id.EmailVerified || id.Provider != SSOGitHub {
		t.Fatalf("bad identity %+v", id)
	}
	if gotVerifier != req.Verifier {
		t.Fatalf("verifier not sent")
	}
	if _, err := cfg.Exchange(context.Background(), "wrong", req); err == nil || !strings.Contains(err.Error(), "bad_verification_code") {
		t.Fatalf("expected provider error, got %v", err)
	}
}

func TestQQExchange(t *testing.T) {
	for _, legacy := range []bool{false, true} {
		srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			q := r.URL.Query()
			switch r.URL.Path {
			case "/oauth2.0/token":
				if q.Get("client_id") != "101" || q.Get("client_secret") != "key" || q.Get("code") != "qc" || q.Get("grant_type") != "authorization_code" {
					w.Write([]byte(`{"error":100019,"error_description":"code to access token error"}`))
					return
				}
				if legacy {
					w.Write([]byte(`access_token=QQAT&expires_in=7776000&refresh_token=RT`))
				} else {
					w.Write([]byte(`{"access_token":"QQAT","expires_in":"7776000","refresh_token":"RT"}`))
				}
			case "/oauth2.0/me":
				if q.Get("access_token") != "QQAT" {
					w.Write([]byte(`{"error":100016,"error_description":"access token check failed"}`))
					return
				}
				if legacy {
					w.Write([]byte("callback( {\"client_id\":\"101\",\"openid\":\"OPENID123\"} );\n"))
				} else {
					w.Write([]byte(`{"client_id":"101","openid":"OPENID123"}`))
				}
			case "/user/get_user_info":
				if q.Get("openid") != "OPENID123" || q.Get("oauth_consumer_key") != "101" {
					w.Write([]byte(`{"ret":-1,"msg":"bad"}`))
					return
				}
				w.Write([]byte(`{"ret":0,"msg":"","nickname":"番茄","figureurl_qq_1":"http://q.qlogo.cn/40","figureurl_qq_2":"http://q.qlogo.cn/100"}`))
			}
		}))
		cfg := &SSOConfig{Provider: SSOQQ, Enabled: true, ClientID: "101", ClientSecret: "key", APIBase: srv.URL, Scopes: []string{"get_user_info"}}
		req := cfg.NewAuthRequest("https://sora.example/session/sso/qq")
		u, _ := cfg.AuthCodeURL(context.Background(), req)
		pu, _ := url.Parse(u)
		if pu.Path != "/oauth2.0/authorize" || pu.Query().Get("client_id") != "101" || pu.Query().Get("scope") != "get_user_info" || pu.Query().Get("code_challenge") != "" {
			t.Fatalf("bad qq auth url %s", u)
		}
		id, err := cfg.Exchange(context.Background(), "qc", req)
		if err != nil {
			t.Fatal(legacy, err)
		}
		if id.Subject != "OPENID123" || id.Name != "番茄" || id.Avatar != "http://q.qlogo.cn/100" || id.Email != "" {
			t.Fatalf("bad identity %+v", id)
		}
		if _, err := cfg.Exchange(context.Background(), "bad", req); err == nil || !strings.Contains(err.Error(), "100019") {
			t.Fatalf("expected qq error, got %v", err)
		}
		srv.Close()
	}
}

func fakeJWT(claims map[string]any) string {
	h := base64.RawURLEncoding.EncodeToString([]byte(`{"alg":"RS256","typ":"JWT"}`))
	b, _ := json.Marshal(claims)
	return h + "." + base64.RawURLEncoding.EncodeToString(b) + ".sig"
}

func TestOIDCExchange(t *testing.T) {
	var srv *httptest.Server
	var nonce, challenge string
	srv = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/.well-known/openid-configuration":
			json.NewEncoder(w).Encode(map[string]any{"issuer": srv.URL, "authorization_endpoint": srv.URL + "/auth",
				"token_endpoint": srv.URL + "/token", "userinfo_endpoint": srv.URL + "/userinfo",
				"token_endpoint_auth_methods_supported": []string{"client_secret_post"}})
		case "/token":
			_ = r.ParseForm()
			if r.Form.Get("client_secret") != "osec" || PKCEChallenge(r.Form.Get("code_verifier")) != challenge {
				w.WriteHeader(400)
				w.Write([]byte(`{"error":"invalid_grant"}`))
				return
			}
			json.NewEncoder(w).Encode(map[string]any{"access_token": "AT", "token_type": "Bearer",
				"id_token": fakeJWT(map[string]any{"iss": srv.URL, "aud": "oid", "sub": "u-1", "nonce": nonce, "exp": 4102444800})})
		case "/userinfo":
			json.NewEncoder(w).Encode(map[string]any{"sub": "u-1", "email": "Alice@Example.com", "email_verified": true, "preferred_username": "alice"})
		}
	}))
	defer srv.Close()
	cfg := &SSOConfig{Provider: SSOOIDC, Enabled: true, ClientID: "oid", ClientSecret: "osec", Wellknown: srv.URL,
		Scopes: []string{"openid", "email", "profile"}, PKCE: true, AuthMethod: "auto"}
	req := cfg.NewAuthRequest("https://sora.example/session/sso/oidc")
	u, err := cfg.AuthCodeURL(context.Background(), req)
	if err != nil {
		t.Fatal(err)
	}
	pu, _ := url.Parse(u)
	nonce, challenge = pu.Query().Get("nonce"), pu.Query().Get("code_challenge")
	if pu.Path != "/auth" || nonce == "" || challenge != PKCEChallenge(req.Verifier) || pu.Query().Get("scope") != "openid email profile" {
		t.Fatalf("bad auth url %s", u)
	}
	id, err := cfg.Exchange(context.Background(), "code", req)
	if err != nil {
		t.Fatal(err)
	}
	if id.Subject != "u-1" || id.Email != "alice@example.com" || !id.EmailVerified || id.Name != "alice" {
		t.Fatalf("bad identity %+v", id)
	}
	// nonce mismatch must fail
	bad := *req
	bad.Nonce = "other"
	if _, err := cfg.Exchange(context.Background(), "code", &bad); err == nil {
		t.Fatal("expected nonce mismatch")
	}
}

func TestLooseJSON(t *testing.T) {
	m, err := looseJSON([]byte("callback( {\"openid\":\"x\"} );"))
	if err != nil || mstr(m, "openid") != "x" {
		t.Fatal(m, err)
	}
	if _, err := looseJSON([]byte("<html>")); err == nil {
		t.Fatal("expected error")
	}
}
