package httpx

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"snapkas/api/internal/auth"
	"snapkas/api/internal/category"
	"snapkas/api/internal/export"
	"snapkas/api/internal/extraction"
	"snapkas/api/internal/repeat"
	"snapkas/api/internal/testdb"
	"snapkas/api/internal/transaction"
)

var testCookie = Cookie{Name: "session", Secure: true}

func TestTransactionRoutes(t *testing.T) {
	pool := testdb.New(t)
	mux := http.NewServeMux()
	accounts := auth.NewService(auth.NewRepository(pool), []string{"a@example.com", "b@example.com"}, time.Now)
	RegisterAuth(mux, accounts, testCookie)
	service := transaction.NewService(transaction.NewRepository(pool))
	RegisterTransactions(mux, NewGuard(accounts, testCookie), service)
	RegisterCategories(mux, NewGuard(accounts, testCookie), category.NewService(category.NewRepository(pool)))
	RegisterExport(mux, NewGuard(accounts, testCookie), export.NewRepository(pool))
	RegisterRepeats(mux, NewGuard(accounts, testCookie), repeat.NewService(repeat.NewRepository(pool)))
	RegisterReports(mux, extraction.Fake{}, NewGuard(accounts, testCookie), service, NewBudget())
	_, token, err := accounts.SignUp(context.Background(), "a@example.com", "a long enough password")
	if err != nil {
		t.Fatal(err)
	}

	tests := []struct {
		name, method, path, body string
		want                     int
		contains                 string
	}{
		{"empty month is an array", "GET", "/transactions?from=2026-12-01&to=2026-12-31", "", 200, `"transactions":[]`},
		{"stats of an empty month", "GET", "/stats?from=2026-12-01&to=2026-12-31", "", 200, `{"days":[],"categories":[]}`},
		{"habits of a new account", "GET", "/habits", "", 200, `{"places":[],"often":[],"sources":[],"last":""}`},
		{"nothing repeats", "GET", "/repeats?today=2026-12-31", "", 200, `{"repeats":[],"due":[],"toPay":0,"toCome":0,"suggestion":null}`},
		{"repeats of no day", "GET", "/repeats", "", 400, "YYYY-MM-DD"},
		{"answer for no repeat", "POST", "/repeats/00000000-0000-4000-8000-00000000000f/answers", `{"day":"2026-12-31"}`, 404, "not found"},
		{"a week of a new account", "GET", "/week?today=2026-12-31", "", 200, `{"spent":0,"difference":null}`},
		{"a week of no day", "GET", "/week", "", 400, "YYYY-MM-DD"},
		{"download nothing yet", "GET", "/export", "", 200, "Date,Type,Amount,Place,Category,Paid with"},
		{"a category without an emoji", "PUT", "/categories/00000000-0000-4000-8000-00000000000a", `{"name":"Health","type":"expense"}`, 400, "emoji"},
		{"merge what is not there", "POST", "/categories/00000000-0000-4000-8000-00000000000a/merge", `{"into":"00000000-0000-4000-8000-00000000000b"}`, 404, "not found"},
		{"no range", "GET", "/transactions", "", 400, "from"},
		{"range too long", "GET", "/stats?from=2025-01-01&to=2026-12-31", "", 400, "366"},
		{"unknown type", "GET", "/transactions?from=2026-12-01&to=2026-12-31&type=x", "", 400, "type"},
		{"bad page", "GET", "/transactions?from=2026-12-01&to=2026-12-31&page=x", "", 400, "page"},
		{"summary", "POST", "/report-summary", `{"period":"month","today":"2026-12-17"}`, 200, "sample summary"},
		{"summary of what", "POST", "/report-summary", `{"period":"week","today":"2026-12-17"}`, 400, "period"},
		{"delete unknown", "DELETE", "/transactions/00000000-0000-4000-8000-00000000000f", "", 404, "not found"},
		{"categories are seeded", "GET", "/categories", "", 200, "Food \\u0026 drink"},
		{"broken body", "POST", "/transactions", "{", 400, "error"},
		{"invalid amount", "POST", "/transactions", `{"amount":0}`, 400, "error"},
		{"a zero byte in a name", "POST", "/transactions", `{"id":"00000000-0000-4000-8000-00000000000e","type":"moved","amount":1,"merchant":"a\u0000b","date":"2026-12-17"}`, 400, "cannot be saved"},
		{"a search that is no text", "GET", "/transactions?from=2026-12-01&to=2026-12-31&q=%ff", "", 400, "cannot be saved"},
		{"a new password without the old one", "POST", "/auth/password", `{"current":"not the password","next":"another long password"}`, 400, "current password"},
		{"oversize body", "POST", "/transactions", `{"merchant":"` + strings.Repeat("a", maxJSONBytes) + `"}`, 400, "error"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			rec := httptest.NewRecorder()
			req := httptest.NewRequest(tc.method, tc.path, strings.NewReader(tc.body))
			req.AddCookie(&http.Cookie{Name: testCookie.Name, Value: token})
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
	RegisterAuth(mux, accounts, testCookie)
	RegisterTransactions(mux, NewGuard(accounts, testCookie), nil)
	RegisterExtractions(mux, nil, NewGuard(accounts, testCookie), nil, NewBudget())
	RegisterGoals(mux, NewGuard(accounts, testCookie), nil)
	RegisterRepeats(mux, NewGuard(accounts, testCookie), nil)
	RegisterCategories(mux, NewGuard(accounts, testCookie), nil)
	RegisterExport(mux, NewGuard(accounts, testCookie), nil)
	RegisterReports(mux, nil, NewGuard(accounts, testCookie), nil, NewBudget())

	for _, route := range []string{"GET /categories", "GET /habits", "GET /transactions", "GET /stats", "POST /transactions", "PUT /transactions/x", "DELETE /transactions/x", "POST /transactions/batch", "POST /transactions/matches", "POST /extractions", "POST /auth/password", "POST /report-summary", "GET /goals", "PUT /goals/x", "DELETE /goals/x", "POST /goals/x/deposits", "DELETE /goals/x/deposits/y", "GET /repeats", "PUT /repeats/x", "DELETE /repeats/x", "POST /repeats/x/answers", "POST /repeats/declined", "GET /week", "GET /export", "PUT /categories/x", "DELETE /categories/x", "POST /categories/order", "POST /categories/x/merge"} {
		method, path, _ := strings.Cut(route, " ")
		for _, token := range []string{"", "made-up"} {
			req := httptest.NewRequest(method, path, nil)
			req.AddCookie(&http.Cookie{Name: testCookie.Name, Value: token})
			rec := httptest.NewRecorder()
			mux.ServeHTTP(rec, req)
			if rec.Code != http.StatusUnauthorized {
				t.Errorf("%s with %q: %d", route, token, rec.Code)
			}
		}
	}

	// Who am I is asked by every visitor, so nobody is an answer.
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest("GET", "/me", nil))
	if rec.Code != http.StatusOK || strings.TrimSpace(rec.Body.String()) != "null" {
		t.Errorf("GET /me without a session: %d %s", rec.Code, rec.Body)
	}
}
