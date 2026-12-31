package samples_test

import (
	"encoding/json"
	"os"
	"strings"
	"testing"

	"snapkas/api/internal/domain"
	"snapkas/api/internal/extraction"
	"snapkas/api/internal/samples"
)

// defaults are the categories every account starts with.
var defaults = []domain.Category{
	{ID: "1", Name: "Food & drink", Type: domain.Expense}, {ID: "2", Name: "Transport", Type: domain.Expense},
	{ID: "3", Name: "Shopping", Type: domain.Expense}, {ID: "4", Name: "Bills", Type: domain.Expense},
	{ID: "5", Name: "Other", Type: domain.Expense}, {ID: "6", Name: "Salary", Type: domain.Income},
	{ID: "7", Name: "Other income", Type: domain.Income},
}

func TestEveryAnswerHasItsPictureAndPassesTheChecks(t *testing.T) {
	pictures, err := os.ReadDir("pictures")
	if err != nil {
		t.Fatal(err)
	}
	if len(pictures) != len(samples.All()) || len(pictures) < 12 {
		t.Errorf("%d pictures, %d answers", len(pictures), len(samples.All()))
	}
	for name, raw := range samples.All() {
		if _, err := os.Stat("pictures/" + name); err != nil {
			t.Errorf("%s has an answer and no picture: run make samples", name)
		}
		if _, err := os.Stat("pages/" + strings.TrimSuffix(name, ".jpg") + ".html"); err != nil {
			t.Errorf("%s has no page", name)
		}
		var want samples.Rows
		if err := json.Unmarshal(raw, &want); err != nil {
			t.Fatalf("%s: %v", name, err)
		}
		if len(want.Rows) == 0 {
			continue // a picture without a payment
		}
		got, err := extraction.Parse(raw, defaults)
		if err != nil || got.Skipped != 0 || len(got.Drafts) != len(want.Rows) {
			t.Errorf("%s: %+v, %v", name, got, err)
		}
		for _, draft := range got.Drafts {
			if (draft.CategoryID == "") != (draft.Type == domain.Moved) || draft.Merchant == "" {
				t.Errorf("%s: %+v has no category or place", name, draft)
			}
		}
	}
}

func TestCompare(t *testing.T) {
	coffee := samples.Row{Type: "expense", Amount: 25000, Merchant: "Kopi Senja", Date: "2026-12-31", Category: "Food & drink", Source: "GoPay"}
	ride := samples.Row{Type: "expense", Amount: 18500, Merchant: "Ojek Kilat", Date: "2026-12-31", Category: "Transport", Source: "GoPay"}
	with := func(r samples.Row, change func(*samples.Row)) samples.Row { change(&r); return r }
	want := samples.Rows{Rows: []samples.Row{coffee, coffee, ride}}

	tests := []struct {
		name                string
		got                 samples.Rows
		right, wrong, notes int
	}{
		{"the same", want, 3, 0, 0},
		{"another order, longer name", samples.Rows{Rows: []samples.Row{ride, with(coffee, func(r *samples.Row) { r.Merchant = "KOPI SENJA TEBET" }), coffee}}, 3, 0, 0},
		{"one of two equal coffees missing", samples.Rows{Rows: []samples.Row{coffee, ride}}, 2, 1, 0},
		{"wrong amount", samples.Rows{Rows: []samples.Row{coffee, coffee, with(ride, func(r *samples.Row) { r.Amount = 185000 })}}, 2, 1, 0},
		{"a balance read as an entry", samples.Rows{Rows: append([]samples.Row{{Type: "income", Amount: 147250, Merchant: "Saldo", Date: "2026-12-31"}}, want.Rows...)}, 3, 1, 0},
		{"another category", samples.Rows{Rows: []samples.Row{coffee, coffee, with(ride, func(r *samples.Row) { r.Category = "Other" })}}, 3, 0, 1},
		{"says it is cut off", samples.Rows{Rows: want.Rows, Cut: true}, 3, 0, 1},
		{"nothing", samples.Rows{}, 0, 3, 0},
	}
	for _, tc := range tests {
		v := samples.Compare(want, tc.got)
		if v.Right != tc.right || v.Total != 3 || len(v.Wrong) != tc.wrong || len(v.Notes) != tc.notes {
			t.Errorf("%s: %+v", tc.name, v)
		}
	}
}
