package claude_test

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"testing"
	"time"

	"snapkas/api/internal/claude"
	"snapkas/api/internal/domain"
	"snapkas/api/internal/extraction"
)

var photo = extraction.Photo{Name: "a.jpg", MediaType: "image/jpeg", Data: []byte("img")}

// fakeCLI writes a script that stands in for the `claude` command.
func fakeCLI(t *testing.T, script string) string {
	t.Helper()
	path := filepath.Join(t.TempDir(), "claude")
	if err := os.WriteFile(path, []byte("#!/bin/sh\n"+script+"\n"), 0o700); err != nil { //nolint:gosec // must be executable
		t.Fatal(err)
	}
	return path
}

func TestExtract(t *testing.T) {
	t.Setenv("ANTHROPIC_API_KEY", "must-not-reach-the-cli")
	tests := []struct {
		name, script, want string
		wantErr            bool
		unreadable         bool
	}{
		{name: "returns the structured answer", want: `{"a":1}`,
			script: `echo '{"type":"system"}'; echo '{"type":"result","structured_output":{"a":1}}'`},
		{name: "never passes an API key", want: `{"key":""}`,
			script: `echo "{\"type\":\"result\",\"structured_output\":{\"key\":\"$ANTHROPIC_API_KEY\"}}"`},
		{name: "usage limit", wantErr: true,
			script: `echo '{"type":"result","is_error":true,"result":"usage limit reached"}'; exit 1`},
		{name: "no answer", wantErr: true, unreadable: true, script: `echo '{"type":"result"}'`},
		{name: "crash", wantErr: true, script: `echo boom >&2; exit 1`},
	}
	categories := []domain.Category{{Name: "Food", Type: domain.Expense}}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			raw, err := claude.New(fakeCLI(t, "cat >/dev/null; "+tc.script)).Extract(context.Background(), photo, categories)

			if (err != nil) != tc.wantErr || errors.Is(err, extraction.ErrUnreadable) != tc.unreadable || string(raw) != tc.want {
				t.Errorf("got %q, %v", raw, err)
			}
		})
	}
}

func TestExtractStopsAtTheDeadline(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 100*time.Millisecond)
	defer cancel()

	_, err := claude.New(fakeCLI(t, "sleep 5")).Extract(ctx, photo, nil)

	if !errors.Is(err, context.DeadlineExceeded) {
		t.Errorf("err = %v, want deadline exceeded", err)
	}
}

func TestWrite(t *testing.T) {
	answer := `echo '{"type":"result","structured_output":{"summary":" You spent less. "}}'`
	got, err := claude.New(fakeCLI(t, "cat >/dev/null; "+answer)).Write(context.Background(), "Spent 1")
	if err != nil || got != "You spent less." {
		t.Errorf("got %q, %v", got, err)
	}
	empty := `echo '{"type":"result","structured_output":{"summary":""}}'`
	if _, err := claude.New(fakeCLI(t, "cat >/dev/null; "+empty)).Write(context.Background(), "x"); !errors.Is(err, extraction.ErrUnreadable) {
		t.Errorf("empty summary: %v", err)
	}
}
