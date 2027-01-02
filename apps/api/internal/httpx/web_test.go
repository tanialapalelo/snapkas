package httpx

import (
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"testing/fstest"
)

func TestApp(t *testing.T) {
	web := fstest.MapFS{
		"index.html":       {Data: []byte("the page")},
		"assets/app-1a.js": {Data: []byte("the script")},
		"favicon.svg":      {Data: []byte("the icon")},
	}
	api := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { _, _ = io.WriteString(w, "api "+r.URL.Path) })
	app := App(api, web)

	for _, tc := range []struct {
		name, path string
		status     int
		body       string
		cache      string
	}{
		{"front page", "/", 200, "the page", "no-cache"},
		{"a screen of the app", "/me/activity", 200, "the page", "no-cache"},
		{"hashed file", "/assets/app-1a.js", 200, "the script", "immutable"},
		{"other file", "/favicon.svg", 200, "the icon", "no-cache"},
		{"an old hashed file", "/assets/app-0.js", 404, "not found", ""},
		{"a folder is not listed", "/assets", 200, "the page", "no-cache"},
		{"the api", "/api/me", 200, "api /me", ""},
	} {
		t.Run(tc.name, func(t *testing.T) {
			rec := httptest.NewRecorder()
			app.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, tc.path, nil))
			if rec.Code != tc.status || !strings.Contains(rec.Body.String(), tc.body) || !strings.Contains(rec.Header().Get("Cache-Control"), tc.cache) {
				t.Errorf("%d %q %q", rec.Code, rec.Body, rec.Header().Get("Cache-Control"))
			}
			for _, header := range []string{"Content-Security-Policy", "X-Content-Type-Options", "Referrer-Policy", "Permissions-Policy", "Cross-Origin-Opener-Policy", "Strict-Transport-Security"} {
				if rec.Header().Get(header) == "" {
					t.Errorf("no %s", header)
				}
			}
		})
	}
}

func TestSessionCookieIsSecureWhenAsked(t *testing.T) {
	for _, secure := range []bool{true, false} {
		rec := httptest.NewRecorder()
		Cookie{Name: "session", Secure: secure}.write(rec, "token", 60)
		if got := rec.Result().Cookies()[0]; got.Secure != secure || !got.HttpOnly {
			t.Errorf("secure %v: %+v", secure, got)
		}
	}
}
