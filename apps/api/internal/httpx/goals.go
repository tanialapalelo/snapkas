package httpx

import (
	"context"
	"encoding/json"
	"net/http"

	"snapkas/api/internal/auth"
	"snapkas/api/internal/domain"
)

// Goals is what the handlers need from the business layer.
type Goals interface {
	List(ctx context.Context, userID string) ([]domain.Goal, error)
	Save(ctx context.Context, userID string, g domain.Goal) error
	Delete(ctx context.Context, userID, id string) error
	Deposit(ctx context.Context, userID, goalID string, d domain.Deposit) error
	Undo(ctx context.Context, userID, goalID, depositID string) error
}

// RegisterGoals adds the savings goal routes, all for the signed-in user.
func RegisterGoals(mux *http.ServeMux, guard Guard, service Goals) {
	mux.HandleFunc("GET /goals", guard(func(w http.ResponseWriter, r *http.Request, user auth.User) {
		list, err := service.List(r.Context(), user.ID)
		respond(w, http.StatusOK, list, err)
	}))
	mux.HandleFunc("PUT /goals/{id}", guard(func(w http.ResponseWriter, r *http.Request, user auth.User) {
		var g domain.Goal
		if readJSON(w, r, &g) {
			g.ID = r.PathValue("id")
			respond(w, http.StatusOK, struct{}{}, service.Save(r.Context(), user.ID, g))
		}
	}))
	mux.HandleFunc("DELETE /goals/{id}", guard(func(w http.ResponseWriter, r *http.Request, user auth.User) {
		respond(w, http.StatusOK, struct{}{}, service.Delete(r.Context(), user.ID, r.PathValue("id")))
	}))
	mux.HandleFunc("POST /goals/{id}/deposits", guard(func(w http.ResponseWriter, r *http.Request, user auth.User) {
		var d domain.Deposit
		if readJSON(w, r, &d) {
			respond(w, http.StatusCreated, struct{}{}, service.Deposit(r.Context(), user.ID, r.PathValue("id"), d))
		}
	}))
	mux.HandleFunc("DELETE /goals/{id}/deposits/{deposit}", guard(func(w http.ResponseWriter, r *http.Request, user auth.User) {
		respond(w, http.StatusOK, struct{}{}, service.Undo(r.Context(), user.ID, r.PathValue("id"), r.PathValue("deposit")))
	}))
}

// readJSON decodes a small body, or answers 400.
func readJSON(w http.ResponseWriter, r *http.Request, into any) bool {
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, maxJSONBytes)).Decode(into); err != nil {
		writeJSON(w, http.StatusBadRequest, errorBody{"the request body is not valid"})
		return false
	}
	return true
}
