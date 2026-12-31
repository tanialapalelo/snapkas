package claude_test

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/anthropics/anthropic-sdk-go/v2/option"

	"snapkas/api/internal/claude"
	"snapkas/api/internal/domain"
	"snapkas/api/internal/extraction"
)

func TestExtractThroughTheAPI(t *testing.T) {
	message := func(stop, content string) string {
		return `{"id":"m","type":"message","role":"assistant","model":"x","stop_reason":"` + stop +
			`","content":[` + content + `],"usage":{"input_tokens":1,"output_tokens":1}}`
	}
	tests := []struct {
		name, body, want string
		status           int
		wantErr          bool
		unreadable       bool
	}{
		{name: "skips thinking", status: 200, want: `{"a":1}`,
			body: message("end_turn", `{"type":"thinking","thinking":"","signature":"s"},{"type":"text","text":"{\"a\":1}"}`)},
		{name: "cut off", status: 200, body: message("max_tokens", `{"type":"text","text":"{"}`), wantErr: true, unreadable: true},
		{name: "refused", status: 200, body: message("refusal", ""), wantErr: true, unreadable: true},
		{name: "wrong key", status: 401, body: `{"type":"error","error":{"type":"authentication_error","message":"no"}}`, wantErr: true},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			var sent []byte
			var key string
			server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				sent, _ = io.ReadAll(r.Body)
				key = r.Header.Get("Authorization")
				w.Header().Set("Content-Type", "application/json")
				w.WriteHeader(tc.status)
				_, _ = io.WriteString(w, tc.body)
			}))
			defer server.Close()

			reader := claude.NewAPI("the-key", option.WithBaseURL(server.URL))
			raw, err := reader.Extract(context.Background(), []byte("img"), "image/jpeg", []domain.Category{{Name: "Food", Type: domain.Expense}})

			if (err != nil) != tc.wantErr || errors.Is(err, extraction.ErrUnreadable) != tc.unreadable || string(raw) != tc.want {
				t.Errorf("got %q, %v", raw, err)
			}
			if err != nil && strings.Contains(err.Error(), "aW1n") {
				t.Errorf("the error holds the photo: %v", err)
			}
			if key != "Bearer the-key" || !json.Valid(sent) || !strings.Contains(string(sent), `"data":"aW1n"`) || !strings.Contains(string(sent), "json_schema") {
				t.Errorf("key %q, sent %s", key, sent)
			}
		})
	}
}
