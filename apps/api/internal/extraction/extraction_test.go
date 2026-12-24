package extraction_test

import (
	"context"
	"errors"
	"slices"
	"testing"

	"snapkas/api/internal/domain"
	"snapkas/api/internal/extraction"
)

var categories = []domain.Category{
	{ID: "food", Name: "Food", Type: domain.Expense},
	{ID: "salary", Name: "Salary", Type: domain.Income},
}

func TestParse(t *testing.T) {
	const expense = `{"type":"expense","amount":25000,"merchant":" Kopi ","date":"2026-12-01","category":"Food","source":"GoPay","doubtful":["date","mood"]}`
	const income = `{"type":"income","amount":1,"merchant":"PT","date":"2026-12-01","category":"Salary","source":"BCA","doubtful":[]}`

	got, err := extraction.Parse([]byte(expense), categories)
	if err != nil {
		t.Fatal(err)
	}
	if got.CategoryID != "food" || got.Merchant != "Kopi" || got.Amount != 25000 || !slices.Equal(got.Doubtful, []string{"date"}) {
		t.Errorf("draft = %+v", got)
	}
	if got, err := extraction.Parse([]byte(income), categories); err != nil || got.CategoryID != "salary" {
		t.Errorf("income: %+v, %v", got, err)
	}

	bad := map[string]string{
		"not JSON":                   `{`,
		"zero amount":                `{"type":"expense","amount":0,"date":"2026-12-01","category":"Food"}`,
		"fractional amount":          `{"type":"expense","amount":2.5,"date":"2026-12-01","category":"Food"}`,
		"unknown type":               `{"type":"gift","amount":1,"date":"2026-12-01","category":"Food"}`,
		"bad date":                   `{"type":"expense","amount":1,"date":"yesterday","category":"Food"}`,
		"unknown category":           `{"type":"expense","amount":1,"date":"2026-12-01","category":"Pets"}`,
		"category of the other type": `{"type":"expense","amount":1,"date":"2026-12-01","category":"Salary"}`,
	}
	for name, raw := range bad {
		if _, err := extraction.Parse([]byte(raw), categories); !errors.Is(err, extraction.ErrUnreadable) {
			t.Errorf("%s: err = %v, want ErrUnreadable", name, err)
		}
	}
}

func TestFakeAnswerParses(t *testing.T) {
	raw, err := extraction.Fake{}.Extract(context.Background(), nil, "", categories)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := extraction.Parse(raw, categories); err != nil {
		t.Errorf("fake answer: %v", err)
	}
}
