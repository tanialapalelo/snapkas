package claude_test

import (
	"context"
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

func TestExtract(t *testing.T) {
	tests := []struct {
		name, stopReason string
		wantErr          error
	}{
		{"returns the text", "end_turn", nil},
		{"cut off", "max_tokens", extraction.ErrUnreadable},
		{"refused", "refusal", extraction.ErrUnreadable},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			var request string
			server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				body, _ := io.ReadAll(r.Body)
				request = string(body)
				w.Header().Set("Content-Type", "application/json")
				_, _ = io.WriteString(w, `{"id":"m","type":"message","role":"assistant","model":"claude-haiku-5-5","stop_reason":"`+tc.stopReason+`","content":[{"type":"text","text":"{}"}],"usage":{"input_tokens":1,"output_tokens":1}}`)
			}))
			defer server.Close()

			raw, err := claude.New("test", option.WithBaseURL(server.URL)).Extract(context.Background(), []byte("img"), "image/jpeg",
				[]domain.Category{{Name: "Food", Type: domain.Expense}})

			if !errors.Is(err, tc.wantErr) || (tc.wantErr == nil && string(raw) != "{}") {
				t.Errorf("got %q, %v", raw, err)
			}
			for _, part := range []string{`"claude-haiku-5-5"`, `"image/jpeg"`, `"json_schema"`, "Food (expense)"} {
				if !strings.Contains(request, part) {
					t.Errorf("request lacks %s", part)
				}
			}
		})
	}
}
