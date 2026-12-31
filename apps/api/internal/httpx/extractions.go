package httpx

import (
	"context"
	"errors"
	"io"
	"log"
	"net/http"
	"slices"
	"time"

	"snapkas/api/internal/auth"
	"snapkas/api/internal/extraction"
)

const (
	// maxPhotoBytes bounds an upload. The browser resizes to well under it.
	maxPhotoBytes = 5 << 20
	// The CLI takes a few seconds to start before it reads anything.
	extractTimeout = 60 * time.Second
)

var photoTypes = []string{"image/jpeg", "image/png", "image/webp"}

// RegisterExtractions adds the photo route. The photo stays in memory.
func RegisterExtractions(mux *http.ServeMux, extractor extraction.Extractor, guard Guard, service Transactions, budget *Budget) {
	mux.HandleFunc("POST /extractions", guard(func(w http.ResponseWriter, r *http.Request, user auth.User) {
		photo, status := readPhoto(w, r)
		if status != 0 {
			writeJSON(w, status, errorBody{"send one JPEG, PNG or WebP photo of at most 5 MB"})
			return
		}
		// What the bytes are, not what the browser says they are.
		photo.MediaType = http.DetectContentType(photo.Data)
		if !slices.Contains(photoTypes, photo.MediaType) {
			writeJSON(w, http.StatusBadRequest, errorBody{"that file is not a JPEG, PNG or WebP photo"})
			return
		}
		categories, err := service.Categories(r.Context(), user.ID)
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
		raw, err := extractor.Extract(ctx, photo, categories)
		var reading extraction.Reading
		if err == nil {
			reading, err = extraction.Parse(raw, categories)
		}
		if err == nil {
			// A category that is not remembered costs a tap, not the reading.
			known, failure := service.Places(r.Context(), user.ID)
			if failure != nil {
				log.Printf("recall places: %v", failure)
			}
			reading.Recall(known)
		}
		switch {
		case errors.Is(err, context.DeadlineExceeded):
			writeJSON(w, http.StatusGatewayTimeout, errorBody{"reading the photo took too long"})
		case errors.Is(err, extraction.ErrNoPayment):
			writeJSON(w, http.StatusUnprocessableEntity, errorBody{err.Error()})
		case err != nil:
			log.Printf("extraction failed: %v", err)
			writeJSON(w, http.StatusBadGateway, errorBody{"could not read the photo"})
		default:
			writeJSON(w, http.StatusOK, reading)
		}
	}))
}

// readPhoto returns the "photo" file, or the status to answer with. Parts are
// read in memory, so nothing is ever written to disk.
func readPhoto(w http.ResponseWriter, r *http.Request) (extraction.Photo, int) {
	r.Body = http.MaxBytesReader(w, r.Body, maxPhotoBytes)
	reader, err := r.MultipartReader()
	if err != nil {
		return extraction.Photo{}, http.StatusBadRequest
	}
	for {
		part, err := reader.NextPart()
		if err != nil {
			return extraction.Photo{}, photoStatus(err)
		}
		if part.FormName() != "photo" {
			continue
		}
		data, err := io.ReadAll(part)
		if err != nil {
			return extraction.Photo{}, photoStatus(err)
		}
		return extraction.Photo{Name: part.FileName(), Data: data}, 0
	}
}

func photoStatus(err error) int {
	var tooLarge *http.MaxBytesError
	if errors.As(err, &tooLarge) {
		return http.StatusRequestEntityTooLarge
	}
	return http.StatusBadRequest
}
