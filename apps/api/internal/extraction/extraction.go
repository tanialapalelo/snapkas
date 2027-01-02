// Package extraction turns a model's answer about a photo into drafts the
// user can confirm. Model output is never trusted.
package extraction

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"strings"
	"time"
	"unicode"

	"snapkas/api/internal/domain"
	"snapkas/api/internal/place"
)

var (
	// ErrUnreadable marks a model answer that holds no usable draft.
	ErrUnreadable = errors.New("could not read the photo")
	// ErrNoPayment marks a photo that was read and shows no payment.
	ErrNoPayment = errors.New("no payment found in this picture")
)

// MaxRows is how many entries one photo can give.
const MaxRows = 30

// Fields are the names a draft may mark as doubtful.
var Fields = []string{"type", "amount", "merchant", "date", "category", "source"}

// Photo is one picture to read. It lives in memory only.
type Photo struct {
	// Name is the file's name on the user's device. Only the fake reader looks
	// at it.
	Name      string
	MediaType string
	Data      []byte
}

// Draft is one entry the model read. Nothing is saved until the user confirms it.
type Draft struct {
	Type     domain.Type   `json:"type"`
	Amount   domain.Rupiah `json:"amount"`
	Merchant string        `json:"merchant"`
	Date     string        `json:"date"`
	// CategoryID is empty for moved money, and when the model named none of the
	// user's categories.
	CategoryID string   `json:"categoryId"`
	Source     string   `json:"source"`
	Doubtful   []string `json:"doubtful"`
}

// Reading is everything one photo gave.
type Reading struct {
	Drafts []Draft `json:"drafts"`
	// Cut says that a row at the edge of the photo was left out.
	Cut bool `json:"cut"`
	// Skipped counts the rows that could not be used.
	Skipped int `json:"skipped"`
}

// Extractor reads one photo and returns the model's raw JSON answer.
type Extractor interface {
	Extract(ctx context.Context, photo Photo, categories []domain.Category) ([]byte, error)
}

// Parse validates raw row by row, so one bad row does not lose the others. A
// row whose category is not one of categories for its type is kept without one.
func Parse(raw []byte, categories []domain.Category) (Reading, error) {
	var answer struct {
		Rows []json.RawMessage `json:"rows"`
		Cut  bool              `json:"cut"`
	}
	if err := json.Unmarshal(raw, &answer); err != nil {
		return Reading{}, fmt.Errorf("%w: answer is not valid JSON: %w", ErrUnreadable, err)
	}
	if answer.Rows != nil && len(answer.Rows) == 0 {
		return Reading{}, ErrNoPayment
	}
	reading := Reading{Drafts: []Draft{}, Cut: answer.Cut}
	for _, row := range answer.Rows {
		draft, ok := parseRow(row, categories)
		if !ok || len(reading.Drafts) == MaxRows {
			reading.Skipped++
			continue
		}
		reading.Drafts = append(reading.Drafts, draft)
	}
	if len(reading.Drafts) == 0 {
		return Reading{}, fmt.Errorf("%w: none of %d rows can be used", ErrUnreadable, len(answer.Rows))
	}
	return reading, nil
}

// Recall puts what the user chose before for a place over what the model says.
func (r *Reading) Recall(known []domain.Place) {
	for i := range r.Drafts {
		draft := &r.Drafts[i]
		chosen, ok := place.Recall(known, draft.Merchant, draft.Type)
		if !ok {
			continue
		}
		draft.Type, draft.CategoryID = chosen.Type, chosen.CategoryID
		draft.Doubtful = slices.DeleteFunc(draft.Doubtful, func(field string) bool { return field == "type" || field == "category" })
	}
}

func parseRow(raw []byte, categories []domain.Category) (Draft, bool) {
	var row struct {
		Type     domain.Type   `json:"type"`
		Amount   domain.Rupiah `json:"amount"`
		Merchant string        `json:"merchant"`
		Date     string        `json:"date"`
		Category string        `json:"category"`
		Source   string        `json:"source"`
		Doubtful []string      `json:"doubtful"`
	}
	if json.Unmarshal(raw, &row) != nil {
		return Draft{}, false
	}
	if row.Type != domain.Expense && row.Type != domain.Income && row.Type != domain.Moved {
		return Draft{}, false
	}
	if row.Amount <= 0 || row.Amount > domain.MaxAmount {
		return Draft{}, false
	}
	if _, err := time.Parse(time.DateOnly, row.Date); err != nil {
		return Draft{}, false
	}
	doubtful := []string{}
	for _, field := range row.Doubtful {
		if slices.Contains(Fields, field) && !slices.Contains(doubtful, field) {
			doubtful = append(doubtful, field)
		}
	}
	at := slices.IndexFunc(categories, func(c domain.Category) bool { return c.Type == row.Type && c.Name == row.Category })
	categoryID := ""
	switch {
	case row.Type == domain.Moved:
		doubtful = slices.DeleteFunc(doubtful, func(field string) bool { return field == "category" })
	case at >= 0:
		categoryID = categories[at].ID
	case !slices.Contains(doubtful, "category"):
		doubtful = append(doubtful, "category")
	}
	return Draft{
		Type:       row.Type,
		Amount:     row.Amount,
		Merchant:   clip(row.Merchant),
		Date:       row.Date,
		CategoryID: categoryID,
		Source:     clip(row.Source),
		Doubtful:   doubtful,
	}, true
}

// clip makes one line of text that is short enough to be saved.
func clip(text string) string {
	plain := strings.Map(func(r rune) rune {
		if unicode.IsControl(r) {
			return ' '
		}
		return r
	}, strings.ToValidUTF8(text, ""))
	runes := []rune(strings.Join(strings.Fields(plain), " "))
	return strings.TrimSpace(string(runes[:min(len(runes), domain.MaxTextLength)]))
}
