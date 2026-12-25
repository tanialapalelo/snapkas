package extraction

import (
	"context"
	"encoding/json"
	"slices"
	"time"

	"snapkas/api/internal/domain"
)

// Fake stands in for the model (EXTRACTOR=fake): the same draft for every
// photo, with the amount marked doubtful.
type Fake struct{}

// Write stands in for the report summary.
func (Fake) Write(context.Context, string) (string, error) {
	return "This is a sample summary from the fake model.", nil
}

// Extract implements Extractor.
func (Fake) Extract(_ context.Context, _ []byte, _ string, categories []domain.Category) ([]byte, error) {
	at := slices.IndexFunc(categories, func(c domain.Category) bool { return c.Type == domain.Expense })
	category := ""
	if at >= 0 {
		category = categories[at].Name
	}
	return json.Marshal(map[string]any{
		"type": domain.Expense, "amount": 25000, "merchant": "Fake Warung",
		"date": time.Now().Format(time.DateOnly), "category": category,
		"source": "GoPay", "doubtful": []string{"amount"},
	})
}
