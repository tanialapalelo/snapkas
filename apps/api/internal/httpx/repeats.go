package httpx

import (
	"context"
	"net/http"

	"snapkas/api/internal/auth"
	"snapkas/api/internal/domain"
)

// Repeats is what the handlers need from the business layer.
type Repeats interface {
	Upcoming(ctx context.Context, userID, today string) (domain.Upcoming, error)
	Save(ctx context.Context, userID string, r domain.Repeat, today string) error
	Delete(ctx context.Context, userID, id string) error
	Answer(ctx context.Context, userID, id, day string, entry *domain.Transaction) error
	Decline(ctx context.Context, userID, merchant string) error
}

// RegisterRepeats adds what comes back every month, for the signed-in user.
// today is always the user's own date: the server's may be a day off.
func RegisterRepeats(mux *http.ServeMux, guard Guard, service Repeats) {
	mux.HandleFunc("GET /repeats", guard(func(w http.ResponseWriter, r *http.Request, user auth.User) {
		up, err := service.Upcoming(r.Context(), user.ID, r.URL.Query().Get("today"))
		respond(w, http.StatusOK, up, err)
	}))
	mux.HandleFunc("PUT /repeats/{id}", guard(func(w http.ResponseWriter, r *http.Request, user auth.User) {
		var body struct {
			domain.Repeat
			Today string `json:"today"`
		}
		if readJSON(w, r, &body) {
			body.ID = r.PathValue("id")
			respond(w, http.StatusOK, struct{}{}, service.Save(r.Context(), user.ID, body.Repeat, body.Today))
		}
	}))
	mux.HandleFunc("DELETE /repeats/{id}", guard(func(w http.ResponseWriter, r *http.Request, user auth.User) {
		respond(w, http.StatusOK, struct{}{}, service.Delete(r.Context(), user.ID, r.PathValue("id")))
	}))
	mux.HandleFunc("POST /repeats/{id}/answers", guard(func(w http.ResponseWriter, r *http.Request, user auth.User) {
		var body struct {
			Day string `json:"day"`
			// Entry is what was paid. Without it nothing is saved this time.
			Entry *domain.Transaction `json:"entry"`
		}
		if readJSON(w, r, &body) {
			respond(w, http.StatusOK, struct{}{}, service.Answer(r.Context(), user.ID, r.PathValue("id"), body.Day, body.Entry))
		}
	}))
	mux.HandleFunc("POST /repeats/declined", guard(func(w http.ResponseWriter, r *http.Request, user auth.User) {
		var body struct {
			Merchant string `json:"merchant"`
		}
		if readJSON(w, r, &body) {
			respond(w, http.StatusOK, struct{}{}, service.Decline(r.Context(), user.ID, body.Merchant))
		}
	}))
}
