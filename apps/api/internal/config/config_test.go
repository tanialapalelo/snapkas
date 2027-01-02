package config

import (
	"reflect"
	"strings"
	"testing"
)

func TestLoad_Errors(t *testing.T) {
	tests := []struct {
		name    string
		env     map[string]string
		wantErr string // must appear in the error message
	}{
		{"missing database url", map[string]string{"PORT": "8080"}, "DATABASE_URL"},
		{"empty database url", map[string]string{"DATABASE_URL": "", "PORT": "8080"}, "DATABASE_URL"},
		{"missing port", map[string]string{"DATABASE_URL": "postgres://x"}, "PORT"},
		{"port not a number", map[string]string{"DATABASE_URL": "postgres://x", "PORT": "abc"}, "PORT"},
		{"port out of range", map[string]string{"DATABASE_URL": "postgres://x", "PORT": "70000"}, "PORT"},
		{"unknown extractor", map[string]string{"DATABASE_URL": "postgres://x", "PORT": "8080", "EXTRACTOR": "gpt"}, "EXTRACTOR"},
		{"api without a key", map[string]string{"DATABASE_URL": "postgres://x", "PORT": "8080", "EXTRACTOR": "api"}, "ANTHROPIC_API_KEY"},
		{"secure cookie typo", map[string]string{"DATABASE_URL": "postgres://x", "PORT": "8080", "SECURE_COOKIE": "yess"}, "SECURE_COOKIE"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			t.Setenv("DATABASE_URL", "")
			t.Setenv("PORT", "")
			t.Setenv("EXTRACTOR", "")
			t.Setenv("ANTHROPIC_API_KEY", "")
			t.Setenv("SECURE_COOKIE", "")
			for k, v := range tt.env {
				t.Setenv(k, v)
			}
			_, err := Load()
			if err == nil {
				t.Fatal("expected an error, got nil")
			}
			if !strings.Contains(err.Error(), tt.wantErr) {
				t.Errorf("error %q does not mention %s", err, tt.wantErr)
			}
		})
	}
}

func TestLoad_Valid(t *testing.T) {
	t.Setenv("DATABASE_URL", "postgres://x")
	t.Setenv("PORT", "8080")
	t.Setenv("EXTRACTOR", "")
	t.Setenv("HOST", "")
	t.Setenv("WEB_DIR", "/web")
	t.Setenv("SECURE_COOKIE", "true")
	t.Setenv("ALLOWED_EMAILS", " a@b.c, ,d@e.f")
	got, err := Load()
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	want := Config{DatabaseURL: "postgres://x", Port: 8080, Host: "127.0.0.1", AllowedEmails: []string{"a@b.c", "d@e.f"},
		Extractor: ExtractorCLI, WebDir: "/web", SecureCookie: true, SessionCookie: "__Host-snapkas_session"}
	if !reflect.DeepEqual(got, want) {
		t.Errorf("got %+v, want %+v", got, want)
	}
}

// A browser sends its cookies to every port of a laptop, so two apps with one
// name would sign each other out.
func TestTheDemoHasItsOwnSession(t *testing.T) {
	t.Setenv("DATABASE_URL", "postgres://x")
	t.Setenv("PORT", "8080")
	t.Setenv("SECURE_COOKIE", "")
	names := map[string]bool{}
	for _, kind := range []string{ExtractorCLI, ExtractorFake} {
		t.Setenv("EXTRACTOR", kind)
		cfg, err := Load()
		if err != nil || cfg.SessionCookie == "" {
			t.Fatalf("%s: %q, %v", kind, cfg.SessionCookie, err)
		}
		names[cfg.SessionCookie] = true
	}
	if len(names) != 2 {
		t.Errorf("one name for both: %v", names)
	}
}
