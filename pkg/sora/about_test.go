package sora

import "testing"

func TestParseAboutLinks(t *testing.T) {
	got := ParseAboutLinks(`[{"icon":"ri:qq-fill","name":"QQ","url":"tencent://AddContact/?uin=1"},` +
		`{"icon":"x","name":"bad","url":"javascript:alert(1)"},` +
		`{"icon":"","name":"","url":"https://a.b"},` +
		`{"icon":"","name":"Site","url":"/about"},` +
		`{"icon":"","name":"proto","url":"//evil.com"}]`)
	if len(got) != 2 || got[0].Name != "QQ" || got[1].URL != "/about" {
		t.Fatalf("unexpected links: %+v", got)
	}
	if ParseAboutLinks("not json") != nil {
		t.Fatal("bad json should give nil")
	}
	if len(ParseAboutLinks(defaultAboutLinks)) != 3 {
		t.Fatal("default links should all be kept")
	}
}
