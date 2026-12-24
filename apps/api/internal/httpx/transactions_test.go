package httpx

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"snapkas/api/internal/testdb"
	"snapkas/api/internal/transaction"
)

func TestTransactionRoutes(t *testing.T) {
	pool := testdb.New(t)
	mux := http.NewServeMux()
	RegisterTransactions(mux, transaction.NewService(transaction.NewRepository(pool)), "00000000-0000-4000-8000-000000000001")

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
			mux.ServeHTTP(rec, httptest.NewRequest(tc.method, tc.path, strings.NewReader(tc.body)))
			if rec.Code != tc.want || !strings.Contains(rec.Body.String(), tc.contains) {
				t.Errorf("got %d %s, want %d containing %q", rec.Code, rec.Body, tc.want, tc.contains)
			}
		})
	}
}
