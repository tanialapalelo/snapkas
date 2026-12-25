package httpx

import (
	"context"
	"encoding/json"
	"errors"
	"log"
	"net/http"
	"time"

	"snapkas/api/internal/auth"
	"snapkas/api/internal/report"
)

// RegisterReports adds the written summary of a month or a year.
func RegisterReports(mux *http.ServeMux, writer report.Writer, guard Guard, service Transactions, budget *Budget) {
	mux.HandleFunc("POST /report-summary", guard(func(w http.ResponseWriter, r *http.Request, user auth.User) {
		var ask struct {
			Period report.Period `json:"period"`
			// Today is the caller's own date: the server's may be a day off.
			Today string `json:"today"`
		}
		err := json.NewDecoder(http.MaxBytesReader(w, r.Body, maxJSONBytes)).Decode(&ask)
		today, badDate := time.Parse(time.DateOnly, ask.Today)
		if err != nil || badDate != nil || (ask.Period != report.Month && ask.Period != report.Year) {
			writeJSON(w, http.StatusBadRequest, errorBody{"send a period, month or year, and today's date"})
			return
		}

		facts, err := factsFor(r.Context(), service, user.ID, ask.Period, today)
		if err != nil {
			respond(w, http.StatusOK, nil, err)
			return
		}
		release, err := budget.take(r.Context(), user.ID)
		if errors.Is(err, errPhotoLimit) {
			writeJSON(w, http.StatusTooManyRequests, errorBody{err.Error()})
			return
		}
		if err != nil {
			return // the browser gave up while waiting
		}
		defer release()

		ctx, cancel := context.WithTimeout(r.Context(), extractTimeout)
		defer cancel()
		summary, err := writer.Write(ctx, facts)
		if err != nil {
			log.Printf("summary failed: %v", err)
			writeJSON(w, http.StatusBadGateway, errorBody{"could not write the summary"})
			return
		}
		writeJSON(w, http.StatusOK, map[string]string{"summary": summary})
	}))
}

func factsFor(ctx context.Context, service Transactions, userID string, period report.Period, today time.Time) (string, error) {
	from, to, beforeFrom, beforeTo := report.Ranges(period, today)
	now, err := service.Stats(ctx, userID, from.Format(time.DateOnly), to.Format(time.DateOnly))
	if err != nil {
		return "", err
	}
	before, err := service.Stats(ctx, userID, beforeFrom.Format(time.DateOnly), beforeTo.Format(time.DateOnly))
	if err != nil {
		return "", err
	}
	categories, err := service.Categories(ctx, userID)
	if err != nil {
		return "", err
	}
	return report.Facts(period, from, to, now, before, categories), nil
}
