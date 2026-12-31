package extraction

import (
	"context"
	"encoding/json"
	"errors"
	"path"
	"slices"
	"strings"
	"time"

	"snapkas/api/internal/domain"
	"snapkas/api/internal/samples"
)

// slowReading is long enough to see the page wait.
const slowReading = 6 * time.Second

// Fake stands in for the model (EXTRACTOR=fake). The name of the file chooses
// the answer: a picture from internal/samples gives its own rows, a name that
// holds a word from scenarios gives that case, and any other name a receipt.
type Fake struct{}

// Write stands in for the report summary.
func (Fake) Write(context.Context, string) (string, error) {
	return "This is a sample summary from the fake model.", nil
}

type row struct {
	Type     domain.Type   `json:"type"`
	Amount   domain.Rupiah `json:"amount"`
	Merchant string        `json:"merchant"`
	Date     string        `json:"date"`
	Category string        `json:"category"`
	Source   string        `json:"source"`
	Doubtful []string      `json:"doubtful"`
}

type answer struct {
	Rows []row `json:"rows"`
	Cut  bool  `json:"cut"`
}

// Extract implements Extractor.
func (Fake) Extract(ctx context.Context, photo Photo, categories []domain.Category) ([]byte, error) {
	name := strings.ToLower(path.Base(photo.Name))
	if raw, ok := samples.Answer(name); ok {
		return raw, nil
	}
	switch {
	case strings.Contains(name, "empty"):
		return []byte(`{"rows":[],"cut":false}`), nil
	case strings.Contains(name, "nonsense"):
		return []byte("What a lovely cat."), nil
	case strings.Contains(name, "error"):
		return nil, errors.New("the fake reader fails for this file name")
	case strings.Contains(name, "slow"):
		select {
		case <-time.After(slowReading):
		case <-ctx.Done():
			return nil, ctx.Err()
		}
	}
	for _, s := range scenarios {
		if strings.Contains(name, s.word) {
			return json.Marshal(s.answer(time.Now()))
		}
	}
	return json.Marshal(answer{Rows: []row{{
		Type: domain.Expense, Amount: 25_000, Merchant: "Fake Warung",
		Date: time.Now().Format(time.DateOnly), Category: firstExpense(categories),
		Source: "GoPay", Doubtful: []string{"amount"},
	}}})
}

func firstExpense(categories []domain.Category) string {
	at := slices.IndexFunc(categories, func(c domain.Category) bool { return c.Type == domain.Expense })
	if at < 0 {
		return ""
	}
	return categories[at].Name
}

// scenarios are the cases a person or a test wants to see, dated from today.
var scenarios = []struct {
	word   string
	answer func(now time.Time) answer
}{
	{"history", func(now time.Time) answer { return answer{Rows: history(now)} }},
	{"cut", func(now time.Time) answer { return answer{Rows: history(now)[:4], Cut: true} }},
	{"topup", func(now time.Time) answer { return answer{Rows: history(now)[3:4]} }},
	{"doubt", func(now time.Time) answer {
		date := now.Format(time.DateOnly)
		return answer{Rows: []row{
			{domain.Expense, 187_500, "TRF 0912 KARTIKA", date, "", "BCA", []string{"merchant", "category"}},
			{domain.Moved, 500_000, "TRSF E-BANKING 0912", date, "", "BCA", []string{"type"}},
		}}
	}},
	{"mixed", func(now time.Time) answer {
		rows := history(now)[:3]
		rows[1].Amount = -5
		return answer{Rows: rows}
	}},
	{"many", func(now time.Time) answer {
		var rows []row
		for i := range MaxRows + 5 {
			next := history(now)[i%5]
			next.Amount += domain.Rupiah(i) * 1000
			rows = append(rows, next)
		}
		return answer{Rows: rows}
	}},
}

// history is a wallet's list: nine rows, two of them the same coffee.
func history(now time.Time) []row {
	day := func(ago int) string { return now.AddDate(0, 0, -ago).Format(time.DateOnly) }
	const food, transport, shopping, bills = "Food & drink", "Transport", "Shopping", "Bills"
	out := func(ago int, merchant string, amount domain.Rupiah, category string, doubtful ...string) row {
		return row{domain.Expense, amount, merchant, day(ago), category, "GoPay", append([]string{}, doubtful...)}
	}
	return []row{
		out(0, "Kopi Senja", 25_000, food),
		out(0, "Kopi Senja", 25_000, food),
		out(1, "Ojek Kilat", 18_500, transport),
		{domain.Moved, 200_000, "Top Up GoPay", day(1), food, "GoPay", []string{}},
		out(2, "Warung Bu Tini", 32_000, food),
		out(3, "Toko Segar", 146_300, shopping, "category"),
		out(4, "Pulsa Data", 52_000, bills),
		{domain.Income, 75_000, "Raka P", day(5), "Other income", "GoPay", []string{}},
		out(6, "Martabak Bang Jo", 48_000, food),
	}
}
