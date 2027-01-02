package extraction_test

import (
	"context"
	"errors"
	"slices"
	"strings"
	"testing"

	"snapkas/api/internal/domain"
	"snapkas/api/internal/extraction"
)

var categories = []domain.Category{
	{ID: "food", Name: "Food", Type: domain.Expense},
	{ID: "salary", Name: "Salary", Type: domain.Income},
}

const expense = `{"type":"expense","amount":25000,"merchant":" Kopi ","date":"2026-12-01","category":"Food","source":"GoPay","doubtful":["date","mood","date"]}`

func rows(list ...string) []byte {
	return []byte(`{"cut":false,"rows":[` + strings.Join(list, ",") + `]}`)
}

func TestParse(t *testing.T) {
	const income = `{"type":"income","amount":1,"merchant":"PT","date":"2026-12-01","category":"Salary","source":"BCA","doubtful":[]}`

	got, err := extraction.Parse(rows(expense, expense, income), categories)
	if err != nil || len(got.Drafts) != 3 || got.Skipped != 0 || got.Cut {
		t.Fatalf("reading = %+v, %v", got, err)
	}
	first := got.Drafts[0]
	if first.CategoryID != "food" || first.Merchant != "Kopi" || first.Amount != 25000 || !slices.Equal(first.Doubtful, []string{"date"}) {
		t.Errorf("draft = %+v", first)
	}
	if got.Drafts[2].CategoryID != "salary" {
		t.Errorf("income = %+v", got.Drafts[2])
	}
	if cut, err := extraction.Parse([]byte(`{"cut":true,"rows":[`+expense+`]}`), categories); err != nil || !cut.Cut {
		t.Errorf("cut = %+v, %v", cut, err)
	}
}

func TestOneBadRowDoesNotLoseTheOthers(t *testing.T) {
	bad := map[string]string{
		"not an object":     `"a row"`,
		"zero amount":       `{"type":"expense","amount":0,"date":"2026-12-01","category":"Food"}`,
		"negative amount":   `{"type":"expense","amount":-1,"date":"2026-12-01","category":"Food"}`,
		"fractional amount": `{"type":"expense","amount":2.5,"date":"2026-12-01","category":"Food"}`,
		"unknown type":      `{"type":"gift","amount":1,"date":"2026-12-01","category":"Food"}`,
		"bad date":          `{"type":"expense","amount":1,"date":"yesterday","category":"Food"}`,
	}
	for name, row := range bad {
		got, err := extraction.Parse(rows(expense, row, expense), categories)
		if err != nil || len(got.Drafts) != 2 || got.Skipped != 1 {
			t.Errorf("%s: %+v, %v", name, got, err)
		}
		if _, err := extraction.Parse(rows(row), categories); !errors.Is(err, extraction.ErrUnreadable) {
			t.Errorf("%s alone: err = %v, want ErrUnreadable", name, err)
		}
	}
	if _, err := extraction.Parse(rows(), categories); !errors.Is(err, extraction.ErrNoPayment) {
		t.Errorf("no rows: err = %v, want ErrNoPayment", err)
	}
	for _, raw := range []string{`{`, `[]`, `{}`, `{"rows":"none"}`} {
		if _, err := extraction.Parse([]byte(raw), categories); !errors.Is(err, extraction.ErrUnreadable) {
			t.Errorf("%s: err = %v, want ErrUnreadable", raw, err)
		}
	}
}

func TestAnUnknownCategoryIsLeftToTheUser(t *testing.T) {
	for _, category := range []string{"Pets", "Salary", ""} {
		got, err := extraction.Parse(rows(strings.Replace(expense, `"Food"`, `"`+category+`"`, 1)), categories)
		if err != nil || got.Drafts[0].CategoryID != "" || !slices.Contains(got.Drafts[0].Doubtful, "category") {
			t.Errorf("%q: %+v, %v", category, got, err)
		}
	}
}

func TestMovedMoneyHasNoCategory(t *testing.T) {
	got, err := extraction.Parse(rows(`{"type":"moved","amount":200000,"merchant":"Top Up GoPay","date":"2026-12-01","category":"Food","source":"BCA","doubtful":["type","category"]}`), categories)
	if err != nil || got.Drafts[0].Type != domain.Moved || got.Drafts[0].CategoryID != "" || !slices.Equal(got.Drafts[0].Doubtful, []string{"type"}) {
		t.Errorf("%+v, %v", got, err)
	}
}

func TestRecallCorrectsTheModel(t *testing.T) {
	reading, err := extraction.Parse(rows(
		`{"type":"expense","amount":1,"merchant":"KOPI SENJA TEBET","date":"2026-12-01","category":"Pets","source":"","doubtful":["amount","category"]}`,
		`{"type":"expense","amount":2,"merchant":"Trsf 0912","date":"2026-12-01","category":"Food","source":"","doubtful":["type"]}`,
		`{"type":"expense","amount":3,"merchant":"Somewhere new","date":"2026-12-01","category":"Food","source":"","doubtful":[]}`,
	), categories)
	if err != nil {
		t.Fatal(err)
	}
	reading.Recall([]domain.Place{{Key: "kopi senja", Type: domain.Expense, CategoryID: "coffee"}, {Key: "trsf 0912", Type: domain.Moved}})
	coffee, transfer, unknown := reading.Drafts[0], reading.Drafts[1], reading.Drafts[2]
	if coffee.CategoryID != "coffee" || !slices.Equal(coffee.Doubtful, []string{"amount"}) {
		t.Errorf("coffee = %+v", coffee)
	}
	if transfer.Type != domain.Moved || transfer.CategoryID != "" || len(transfer.Doubtful) != 0 {
		t.Errorf("transfer = %+v", transfer)
	}
	if unknown.CategoryID != "food" {
		t.Errorf("unknown = %+v", unknown)
	}
}

func TestAPhotoGivesThirtyRowsAtMost(t *testing.T) {
	got, err := extraction.Parse(rows(slices.Repeat([]string{expense}, extraction.MaxRows+5)...), categories)
	if err != nil || len(got.Drafts) != extraction.MaxRows || got.Skipped != 5 {
		t.Errorf("%d drafts, %d skipped, %v", len(got.Drafts), got.Skipped, err)
	}
}

func TestFake(t *testing.T) {
	defaults := []domain.Category{
		{ID: "1", Name: "Food & drink", Type: domain.Expense}, {ID: "2", Name: "Transport", Type: domain.Expense},
		{ID: "3", Name: "Shopping", Type: domain.Expense}, {ID: "4", Name: "Bills", Type: domain.Expense},
		{ID: "5", Name: "Other income", Type: domain.Income},
	}
	tests := []struct {
		name                string
		drafts, skipped     int
		cut, refused, fails bool
	}{
		{name: "IMG_1.png", drafts: 1},
		{name: "", drafts: 1},
		{name: "my-History.png", drafts: 9},
		{name: "cut.png", drafts: 4, cut: true},
		{name: "topup.png", drafts: 1},
		{name: "doubtful.png", drafts: 2},
		{name: "mixed.png", drafts: 2, skipped: 1},
		{name: "many.png", drafts: extraction.MaxRows, skipped: 5},
		{name: "gopay-history.jpg", drafts: 8}, // a drawn sample gives its own rows
		{name: "nonsense.png", refused: true},
		{name: "empty.png", refused: true},
		{name: "error.png", fails: true},
	}
	for _, tc := range tests {
		raw, err := extraction.Fake{}.Extract(context.Background(), extraction.Photo{Name: tc.name}, defaults)
		if (err != nil) != tc.fails {
			t.Errorf("%q: extract: %v", tc.name, err)
		}
		if err != nil {
			continue
		}
		got, err := extraction.Parse(raw, defaults)
		if (err != nil) != tc.refused || len(got.Drafts) != tc.drafts || got.Skipped != tc.skipped || got.Cut != tc.cut {
			t.Errorf("%q: %+v, %v", tc.name, got, err)
		}
	}

	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	if _, err := (extraction.Fake{}).Extract(ctx, extraction.Photo{Name: "slow.png"}, defaults); !errors.Is(err, context.Canceled) {
		t.Errorf("a slow reading must stop with its request: %v", err)
	}
}

// A receipt breaks its lines where it likes, and a zero byte cannot be saved at
// all: one such name would stop every row of the picture.
func TestANameIsOneLineOfPlainText(t *testing.T) {
	raw := `{"rows":[{"type":"expense","amount":1,"merchant":" KOPI\n SENJA\u0000\tTebet ","date":"2026-12-17","category":"","source":"Go\u0000Pay","doubtful":[]}]}`
	reading, err := extraction.Parse([]byte(raw), nil)
	if err != nil || reading.Drafts[0].Merchant != "KOPI SENJA Tebet" || reading.Drafts[0].Source != "Go Pay" {
		t.Errorf("%+v, %v", reading, err)
	}
}
