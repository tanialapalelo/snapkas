package httpx

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
)

type fakePinger struct {
	err error
}

func (fp fakePinger) Ping(ctx context.Context) error {
	return fp.err
}

// hungPinger never answers: it returns only when its context ends.
type hungPinger struct{}

func (hungPinger) Ping(ctx context.Context) error {
	<-ctx.Done()
	return ctx.Err()
}

func TestHealthHandler(t *testing.T) {
	tests := []struct {
		name       string
		pinger     Pinger
		wantStatus int
	}{
		{"database answers", fakePinger{err: nil}, http.StatusOK},
		{"database is down", fakePinger{err: errors.New("down")}, http.StatusServiceUnavailable},
		{"database hangs", hungPinger{}, http.StatusServiceUnavailable},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			req := httptest.NewRequest(http.MethodGet, "/health", nil)
			rec := httptest.NewRecorder()

			HealthHandler(tt.pinger).ServeHTTP(rec, req)
			if rec.Code != tt.wantStatus {
				t.Errorf("got status %d, want %d", rec.Code, tt.wantStatus)
			}
		})
	}
}
