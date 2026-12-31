package httpx

import (
	"bytes"
	"context"
	"net/http"

	"snapkas/api/internal/auth"
	"snapkas/api/internal/domain"
	"snapkas/api/internal/export"
)

// Categories is what the handlers need from the business layer.
type Categories interface {
	Save(ctx context.Context, userID string, c domain.Category) error
	Order(ctx context.Context, userID string, ids []string) error
	Merge(ctx context.Context, userID, from, into string) error
	Delete(ctx context.Context, userID, id string) error
}

// RegisterCategories adds the routes that change categories, for the signed-in user.
func RegisterCategories(mux *http.ServeMux, guard Guard, service Categories) {
	mux.HandleFunc("PUT /categories/{id}", guard(func(w http.ResponseWriter, r *http.Request, user auth.User) {
		var c domain.Category
		if readJSON(w, r, &c) {
			c.ID = r.PathValue("id")
			respond(w, http.StatusOK, struct{}{}, service.Save(r.Context(), user.ID, c))
		}
	}))
	mux.HandleFunc("POST /categories/order", guard(func(w http.ResponseWriter, r *http.Request, user auth.User) {
		var body struct {
			IDs []string `json:"ids"`
		}
		if readJSON(w, r, &body) {
			respond(w, http.StatusOK, struct{}{}, service.Order(r.Context(), user.ID, body.IDs))
		}
	}))
	mux.HandleFunc("POST /categories/{id}/merge", guard(func(w http.ResponseWriter, r *http.Request, user auth.User) {
		var body struct {
			Into string `json:"into"`
		}
		if readJSON(w, r, &body) {
			respond(w, http.StatusOK, struct{}{}, service.Merge(r.Context(), user.ID, r.PathValue("id"), body.Into))
		}
	}))
	mux.HandleFunc("DELETE /categories/{id}", guard(func(w http.ResponseWriter, r *http.Request, user auth.User) {
		respond(w, http.StatusOK, struct{}{}, service.Delete(r.Context(), user.ID, r.PathValue("id")))
	}))
}

// Exporter gathers everything of one user.
type Exporter interface {
	Everything(ctx context.Context, userID string) ([]export.Row, error)
}

// RegisterExport adds the download of everything the signed-in user recorded.
func RegisterExport(mux *http.ServeMux, guard Guard, service Exporter) {
	mux.HandleFunc("GET /export", guard(func(w http.ResponseWriter, r *http.Request, user auth.User) {
		rows, err := service.Everything(r.Context(), user.ID)
		var file bytes.Buffer
		if err == nil {
			err = export.Write(&file, rows)
		}
		if err != nil {
			respond(w, http.StatusOK, nil, err)
			return
		}
		h := w.Header()
		h.Set("Content-Type", "text/csv; charset=utf-8")
		h.Set("Content-Disposition", `attachment; filename="snapkas.csv"`)
		h.Set("Cache-Control", "no-store")
		_, _ = file.WriteTo(w)
	}))
}
