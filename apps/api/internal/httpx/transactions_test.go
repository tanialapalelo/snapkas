package httpx

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"snapkas/api/internal/auth"
	"snapkas/api/internal/testdb"
	"snapkas/api/internal/transaction"
)

func TestTransactionRoutes(t *testing.T) {
	pool := testdb.New(t)
	mux := http.NewServeMux()
	accounts := auth.NewService(auth.NewRepository(pool), []string{"a@example.com", "b@example.com"}, time.Now)
	RegisterAuth(mux, accounts)
	RegisterTransactions(mux, NewGuard(accounts), transaction.NewService(transaction.NewRepository(pool)))
	_, token, err := accounts.SignUp(context.Background(), "a@example.com", "a long enough password")
	if err != nil {
		t.Fatal(err)
	}

	tests := []struct {
		name, method, path, body string
		want                     int
		contains                 string
	}{
		{"empty list is an array", "GET", "/transactions", "", 200, "[]"},
		{"categories are seeded", "GET", "/categories", "", 200, "Food \\u0026 drink"},
		{"broken body", "POST", "/transactions", "{", 400, "error"},
		{"invalid amount", "POST", "/transactions", `{"amount":0}`, 400, "error"},
		{"oversize body", "POST", "/transactions", `{"merchant":"` + strings.Repeat("a", maxJSONBytes) + `"}`, 400, "error"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			rec := httptest.NewRecorder()
			req := httptest.NewRequest(tc.method, tc.path, strings.NewReader(tc.body))
			req.AddCookie(&http.Cookie{Name: sessionCookie, Value: token})
			mux.ServeHTTP(rec, req)
			if rec.Code != tc.want || !strings.Contains(rec.Body.String(), tc.contains) {
				t.Errorf("got %d %s, want %d containing %q", rec.Code, rec.Body, tc.want, tc.contains)
			}
		})
	}
}

func TestRoutesNeedASession(t *testing.T) {
	accounts := auth.NewService(auth.NewRepository(testdb.New(t)), nil, time.Now)
	mux := http.NewServeMux()
	RegisterAuth(mux, accounts)
	RegisterTransactions(mux, NewGuard(accounts), nil)
	RegisterExtractions(mux, nil, NewGuard(accounts), nil)

	for _, route := range []string{"GET /me", "GET /categories", "GET /transactions", "POST /transactions", "POST /extractions"} {
		method, path, _ := strings.Cut(route, " ")
		for _, token := range []string{"", "made-up"} {
			req := httptest.NewRequest(method, path, nil)
			req.AddCookie(&http.Cookie{Name: sessionCookie, Value: token})
			rec := httptest.NewRecorder()
			mux.ServeHTTP(rec, req)
			if rec.Code != http.StatusUnauthorized {
				t.Errorf("%s with %q: %d", route, token, rec.Code)
			}
		}
	}
}
