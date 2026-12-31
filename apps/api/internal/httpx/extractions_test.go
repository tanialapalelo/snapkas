package httpx

import (
	"bytes"
	"context"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"testing"

	"snapkas/api/internal/auth"
	"snapkas/api/internal/domain"
	"snapkas/api/internal/extraction"
)

type stubTransactions struct{ Transactions }

func (stubTransactions) Categories(context.Context, string) ([]domain.Category, error) {
	return []domain.Category{{ID: "c1", Name: "Food", Type: domain.Expense}}, nil
}

func (stubTransactions) Places(context.Context, string) ([]domain.Place, error) { return nil, nil }

// signedIn skips the session check.
var signedIn Guard = func(next func(http.ResponseWriter, *http.Request, auth.User)) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) { next(w, r, auth.User{ID: "user"}) }
}

type stubExtractor struct {
	answer string
	err    error
}

func (s stubExtractor) Extract(context.Context, extraction.Photo, []domain.Category) ([]byte, error) {
	return []byte(s.answer), s.err
}

func TestPostExtraction(t *testing.T) {
	jpeg := []byte("\xff\xd8\xff\xe0 pretend photo")
	good := `{"rows":[{"type":"expense","amount":1000,"date":"2026-12-01","category":"Food"}]}`
	tests := []struct {
		name      string
		photo     []byte
		extractor extraction.Extractor
		want      int
	}{
		{"reads a photo", jpeg, stubExtractor{answer: good}, http.StatusOK},
		{"oversize", append(jpeg, make([]byte, maxPhotoBytes)...), stubExtractor{}, http.StatusRequestEntityTooLarge},
		{"not an image", []byte("hello"), stubExtractor{}, http.StatusBadRequest},
		{"timeout", jpeg, stubExtractor{err: context.DeadlineExceeded}, http.StatusGatewayTimeout},
		{"no payment", jpeg, stubExtractor{answer: `{"rows":[]}`}, http.StatusUnprocessableEntity},
		{"nonsense answer", jpeg, stubExtractor{answer: "{}"}, http.StatusBadGateway},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			mux := http.NewServeMux()
			RegisterExtractions(mux, tc.extractor, signedIn, stubTransactions{}, NewBudget())
			var body bytes.Buffer
			form := multipart.NewWriter(&body)
			part, err := form.CreateFormFile("photo", "a.jpg")
			if err != nil {
				t.Fatal(err)
			}
			_, _ = part.Write(tc.photo)
			_ = form.Close()
			req := httptest.NewRequest(http.MethodPost, "/extractions", &body)
			req.Header.Set("Content-Type", form.FormDataContentType())
			rec := httptest.NewRecorder()

			mux.ServeHTTP(rec, req)

			if rec.Code != tc.want {
				t.Errorf("got %d %s, want %d", rec.Code, rec.Body, tc.want)
			}
		})
	}
}
