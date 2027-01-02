package httpx

import (
	"context"
	"encoding/json"
	"errors"
	"log"
	"net/http"
	"strconv"
	"strings"

	"github.com/jackc/pgx/v5/pgconn"

	"snapkas/api/internal/auth"
	"snapkas/api/internal/category"
	"snapkas/api/internal/domain"
	"snapkas/api/internal/goal"
	"snapkas/api/internal/repeat"
	"snapkas/api/internal/transaction"
)

// maxJSONBytes bounds a JSON request body.
const maxJSONBytes = 16 << 10

// dataException starts the code of every Postgres error about a value itself.
const dataException = "22"

// maxEntriesBytes bounds a list of transaction.MaxEntries entries.
const maxEntriesBytes = 256 << 10

// Transactions is what the handlers need from the business layer.
type Transactions interface {
	Create(ctx context.Context, userID string, t domain.Transaction) error
	CreateAll(ctx context.Context, userID string, entries []transaction.New) error
	Matches(ctx context.Context, userID string, entries []transaction.New) ([]transaction.Match, error)
	List(ctx context.Context, userID string, search transaction.Search, page int) (domain.Page, error)
	Update(ctx context.Context, userID string, t domain.Transaction) error
	Delete(ctx context.Context, userID, id string) error
	Categories(ctx context.Context, userID string) ([]domain.Category, error)
	Places(ctx context.Context, userID string) ([]domain.Place, error)
	Habits(ctx context.Context, userID string) (domain.Habits, error)
	Stats(ctx context.Context, userID, from, to string) (domain.Stats, error)
	Week(ctx context.Context, userID, today string) (domain.Week, error)
}

// RegisterTransactions adds the transaction routes, all for the signed-in user.
func RegisterTransactions(mux *http.ServeMux, guard Guard, service Transactions) {
	mux.HandleFunc("GET /categories", guard(func(w http.ResponseWriter, r *http.Request, user auth.User) {
		list, err := service.Categories(r.Context(), user.ID)
		respond(w, http.StatusOK, list, err)
	}))
	mux.HandleFunc("GET /habits", guard(func(w http.ResponseWriter, r *http.Request, user auth.User) {
		habits, err := service.Habits(r.Context(), user.ID)
		respond(w, http.StatusOK, habits, err)
	}))
	mux.HandleFunc("GET /stats", guard(func(w http.ResponseWriter, r *http.Request, user auth.User) {
		stats, err := service.Stats(r.Context(), user.ID, r.URL.Query().Get("from"), r.URL.Query().Get("to"))
		respond(w, http.StatusOK, stats, err)
	}))
	mux.HandleFunc("GET /week", guard(func(w http.ResponseWriter, r *http.Request, user auth.User) {
		week, err := service.Week(r.Context(), user.ID, r.URL.Query().Get("today"))
		respond(w, http.StatusOK, week, err)
	}))
	mux.HandleFunc("GET /transactions", guard(func(w http.ResponseWriter, r *http.Request, user auth.User) {
		page := 1
		if text := r.URL.Query().Get("page"); text != "" {
			page, _ = strconv.Atoi(text) // 0 is rejected by the service
		}
		q := r.URL.Query()
		search := transaction.Search{From: q.Get("from"), To: q.Get("to"), Query: q.Get("q"), Type: q.Get("type"), CategoryID: q.Get("category")}
		list, err := service.List(r.Context(), user.ID, search, page)
		respond(w, http.StatusOK, list, err)
	}))
	mux.HandleFunc("POST /transactions", guard(func(w http.ResponseWriter, r *http.Request, user auth.User) {
		if t, ok := readTransaction(w, r); ok {
			respond(w, http.StatusCreated, t, service.Create(r.Context(), user.ID, t))
		}
	}))
	mux.HandleFunc("POST /transactions/matches", guard(func(w http.ResponseWriter, r *http.Request, user auth.User) {
		if entries, ok := readEntries(w, r); ok {
			matches, err := service.Matches(r.Context(), user.ID, entries)
			respond(w, http.StatusOK, matches, err)
		}
	}))
	mux.HandleFunc("POST /transactions/batch", guard(func(w http.ResponseWriter, r *http.Request, user auth.User) {
		if entries, ok := readEntries(w, r); ok {
			respond(w, http.StatusCreated, map[string]int{"saved": len(entries)}, service.CreateAll(r.Context(), user.ID, entries))
		}
	}))
	mux.HandleFunc("PUT /transactions/{id}", guard(func(w http.ResponseWriter, r *http.Request, user auth.User) {
		if t, ok := readTransaction(w, r); ok {
			t.ID = r.PathValue("id")
			respond(w, http.StatusOK, t, service.Update(r.Context(), user.ID, t))
		}
	}))
	mux.HandleFunc("DELETE /transactions/{id}", guard(func(w http.ResponseWriter, r *http.Request, user auth.User) {
		respond(w, http.StatusOK, struct{}{}, service.Delete(r.Context(), user.ID, r.PathValue("id")))
	}))
}

// readTransaction decodes the body, or answers 400.
func readTransaction(w http.ResponseWriter, r *http.Request) (domain.Transaction, bool) {
	var t domain.Transaction
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, maxJSONBytes)).Decode(&t); err != nil {
		writeJSON(w, http.StatusBadRequest, errorBody{"the request body is not a valid transaction"})
		return t, false
	}
	return t, true
}

// readEntries decodes a list of new entries, or answers 400.
func readEntries(w http.ResponseWriter, r *http.Request) ([]transaction.New, bool) {
	var body struct {
		Entries []transaction.New `json:"entries"`
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, maxEntriesBytes)).Decode(&body); err != nil {
		writeJSON(w, http.StatusBadRequest, errorBody{"the request body is not a valid list of entries"})
		return nil, false
	}
	return body.Entries, true
}

type errorBody struct {
	Error string `json:"error"`
}

// respond is the one place errors become HTTP statuses.
func respond(w http.ResponseWriter, status int, body any, err error) {
	var duplicate *transaction.DuplicateError
	switch {
	case errors.As(err, &duplicate), errors.Is(err, repeat.ErrAnswered), errors.Is(err, category.ErrInUse):
		writeJSON(w, http.StatusConflict, errorBody{err.Error()})
	case errors.Is(err, transaction.ErrInvalid), errors.Is(err, goal.ErrInvalid), errors.Is(err, repeat.ErrInvalid), errors.Is(err, category.ErrInvalid), errors.Is(err, auth.ErrWeakPassword), errors.Is(err, auth.ErrWrongPassword):
		writeJSON(w, http.StatusBadRequest, errorBody{err.Error()})
	case errors.Is(err, auth.ErrNoSession), errors.Is(err, auth.ErrCredentials):
		writeJSON(w, http.StatusUnauthorized, errorBody{err.Error()})
	case errors.Is(err, auth.ErrSignUpClosed):
		writeJSON(w, http.StatusForbidden, errorBody{err.Error()})
	case errors.Is(err, transaction.ErrNotFound), errors.Is(err, goal.ErrNotFound), errors.Is(err, repeat.ErrNotFound), errors.Is(err, category.ErrNotFound):
		writeJSON(w, http.StatusNotFound, errorBody{err.Error()})
	case errors.Is(err, auth.ErrTooMany):
		writeJSON(w, http.StatusTooManyRequests, errorBody{err.Error()})
	case isUnstorable(err):
		writeJSON(w, http.StatusBadRequest, errorBody{"a name or a date in this cannot be saved"})
	case err != nil:
		log.Printf("request failed: %v", err)
		writeJSON(w, http.StatusInternalServerError, errorBody{"something went wrong"})
	default:
		writeJSON(w, status, body)
	}
}

// isUnstorable finds text or dates that Postgres has no place for, such as a zero
// byte in a name. Trying again cannot help, so it must not look like a failure.
func isUnstorable(err error) bool {
	var refused *pgconn.PgError
	return errors.As(err, &refused) && strings.HasPrefix(refused.Code, dataException)
}

func writeJSON(w http.ResponseWriter, status int, body any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	if err := json.NewEncoder(w).Encode(body); err != nil {
		log.Printf("write response: %v", err)
	}
}
