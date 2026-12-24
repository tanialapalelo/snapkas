package httpx

import (
	"context"
	"encoding/json"
	"errors"
	"log"
	"net/http"

	"snapkas/api/internal/auth"
	"snapkas/api/internal/domain"
	"snapkas/api/internal/transaction"
)

// maxJSONBytes bounds a JSON request body.
const maxJSONBytes = 16 << 10

// Transactions is what the handlers need from the business layer.
type Transactions interface {
	Create(ctx context.Context, userID string, t domain.Transaction) error
	List(ctx context.Context, userID string) ([]domain.Transaction, error)
	Categories(ctx context.Context, userID string) ([]domain.Category, error)
}

// RegisterTransactions adds the transaction routes, all for the signed-in user.
func RegisterTransactions(mux *http.ServeMux, guard Guard, service Transactions) {
	mux.HandleFunc("GET /categories", guard(func(w http.ResponseWriter, r *http.Request, user auth.User) {
		list, err := service.Categories(r.Context(), user.ID)
		respond(w, http.StatusOK, list, err)
	}))
	mux.HandleFunc("GET /transactions", guard(func(w http.ResponseWriter, r *http.Request, user auth.User) {
		list, err := service.List(r.Context(), user.ID)
		respond(w, http.StatusOK, list, err)
	}))
	mux.HandleFunc("POST /transactions", guard(func(w http.ResponseWriter, r *http.Request, user auth.User) {
		var t domain.Transaction
		if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, maxJSONBytes)).Decode(&t); err != nil {
			writeJSON(w, http.StatusBadRequest, errorBody{"the request body is not a valid transaction"})
			return
		}
		respond(w, http.StatusCreated, t, service.Create(r.Context(), user.ID, t))
	}))
}

type errorBody struct {
	Error string `json:"error"`
}

// respond is the one place errors become HTTP statuses.
func respond(w http.ResponseWriter, status int, body any, err error) {
	switch {
	case errors.Is(err, transaction.ErrInvalid), errors.Is(err, auth.ErrWeakPassword):
		writeJSON(w, http.StatusBadRequest, errorBody{err.Error()})
	case errors.Is(err, auth.ErrNoSession), errors.Is(err, auth.ErrCredentials):
		writeJSON(w, http.StatusUnauthorized, errorBody{err.Error()})
	case errors.Is(err, auth.ErrSignUpClosed):
		writeJSON(w, http.StatusForbidden, errorBody{err.Error()})
	case errors.Is(err, auth.ErrTooMany):
		writeJSON(w, http.StatusTooManyRequests, errorBody{err.Error()})
	case err != nil:
		log.Printf("request failed: %v", err)
		writeJSON(w, http.StatusInternalServerError, errorBody{"something went wrong"})
	default:
		writeJSON(w, status, body)
	}
}

func writeJSON(w http.ResponseWriter, status int, body any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	if err := json.NewEncoder(w).Encode(body); err != nil {
		log.Printf("write response: %v", err)
	}
}
