// Package extraction turns a model's answer about a photo into a draft the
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

	"snapkas/api/internal/domain"
)

// ErrUnreadable marks a model answer that cannot become a draft.
var ErrUnreadable = errors.New("could not read the photo")

// Fields are the names a draft may mark as doubtful.
var Fields = []string{"type", "amount", "merchant", "date", "category", "source"}

// Draft is what the model read. Nothing is saved until the user confirms it.
type Draft struct {
	Type       domain.Type   `json:"type"`
	Amount     domain.Rupiah `json:"amount"`
	Merchant   string        `json:"merchant"`
	Date       string        `json:"date"`
	CategoryID string        `json:"categoryId"`
	Source     string        `json:"source"`
	Doubtful   []string      `json:"doubtful"`
}

// Extractor reads one photo and returns the model's raw JSON answer.
type Extractor interface {
	Extract(ctx context.Context, image []byte, mediaType string, categories []domain.Category) ([]byte, error)
}

// Parse validates raw. The category name must be one of categories for the
// draft's type. Unknown names in doubtful are dropped.
func Parse(raw []byte, categories []domain.Category) (Draft, error) {
	var answer struct {
		Type     domain.Type   `json:"type"`
		Amount   domain.Rupiah `json:"amount"`
		Merchant string        `json:"merchant"`
		Date     string        `json:"date"`
		Category string        `json:"category"`
		Source   string        `json:"source"`
		Doubtful []string      `json:"doubtful"`
	}
	if err := json.Unmarshal(raw, &answer); err != nil {
		return Draft{}, fmt.Errorf("%w: answer is not valid JSON: %w", ErrUnreadable, err)
	}
	unreadable := func(reason string) (Draft, error) {
		return Draft{}, fmt.Errorf("%w: %s", ErrUnreadable, reason)
	}
	if answer.Type != domain.Expense && answer.Type != domain.Income {
		return unreadable("unknown type")
	}
	if answer.Amount <= 0 || answer.Amount > domain.MaxAmount {
		return unreadable("no amount")
	}
	if _, err := time.Parse(time.DateOnly, answer.Date); err != nil {
		return unreadable("no date")
	}
	at := slices.IndexFunc(categories, func(c domain.Category) bool {
		return c.Type == answer.Type && c.Name == answer.Category
	})
	if at < 0 {
		return unreadable("unknown category")
	}
	doubtful := []string{}
	for _, field := range answer.Doubtful {
		if slices.Contains(Fields, field) {
			doubtful = append(doubtful, field)
		}
	}
	return Draft{
		Type:       answer.Type,
		Amount:     answer.Amount,
		Merchant:   clip(answer.Merchant),
		Date:       answer.Date,
		CategoryID: categories[at].ID,
		Source:     clip(answer.Source),
		Doubtful:   doubtful,
	}, nil
}

// clip keeps text short enough to be saved.
func clip(text string) string {
	runes := []rune(strings.TrimSpace(text))
	return string(runes[:min(len(runes), domain.MaxTextLength)])
}
