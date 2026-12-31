package samples

import (
	"fmt"
	"strings"
)

// Row is one entry of an answer, as far as a comparison needs it.
type Row struct {
	Type     string `json:"type"`
	Amount   int64  `json:"amount"`
	Merchant string `json:"merchant"`
	Date     string `json:"date"`
	Category string `json:"category"`
	Source   string `json:"source"`
}

// Rows is an answer.
type Rows struct {
	Rows []Row `json:"rows"`
	Cut  bool  `json:"cut"`
}

// Verdict says how far an answer is from the right one.
type Verdict struct {
	Right, Total int
	// Wrong would put a wrong number or date in somebody's records.
	Wrong []string
	// Notes are differences a person fixes with one tap, such as a category.
	Notes []string
}

// Compare holds got against want. Rows are matched by amount and date, so one
// row that is missing does not make every later row wrong.
func Compare(want, got Rows) Verdict {
	v := Verdict{Total: len(want.Rows)}
	left := append([]Row(nil), got.Rows...)
	take := func(match func(Row) bool) (Row, bool) {
		for i, row := range left {
			if match(row) {
				left = append(left[:i], left[i+1:]...)
				return row, true
			}
		}
		return Row{}, false
	}
	var unmatched []Row
	for _, w := range want.Rows {
		row, ok := take(func(r Row) bool { return r.Amount == w.Amount && r.Date == w.Date && r.Type == w.Type })
		if !ok {
			unmatched = append(unmatched, w)
			continue
		}
		v.Right++
		if !alike(row.Merchant, w.Merchant) {
			v.Notes = append(v.Notes, fmt.Sprintf("place %q, want %q", row.Merchant, w.Merchant))
		}
		if row.Category != w.Category {
			v.Notes = append(v.Notes, fmt.Sprintf("%s: category %q, want %q", w.Merchant, row.Category, w.Category))
		}
		if !alike(row.Source, w.Source) {
			v.Notes = append(v.Notes, fmt.Sprintf("%s: source %q, want %q", w.Merchant, row.Source, w.Source))
		}
	}
	for _, w := range unmatched {
		row, ok := take(func(r Row) bool { return r.Amount == w.Amount || alike(r.Merchant, w.Merchant) })
		if !ok {
			v.Wrong = append(v.Wrong, "missing: "+w.String())
			continue
		}
		v.Wrong = append(v.Wrong, fmt.Sprintf("read %s, want %s", row, w))
	}
	for _, row := range left {
		v.Wrong = append(v.Wrong, "not in the picture: "+row.String())
	}
	if got.Cut != want.Cut {
		v.Notes = append(v.Notes, fmt.Sprintf("a row is cut off: said %t, want %t", got.Cut, want.Cut))
	}
	return v
}

func (r Row) String() string {
	return fmt.Sprintf("%s %s %d %q", r.Date, r.Type, r.Amount, r.Merchant)
}

// alike is true when one name holds the other: "KOPI SENJA TEBET", "Kopi Senja".
func alike(a, b string) bool {
	a, b = strings.ToLower(strings.TrimSpace(a)), strings.ToLower(strings.TrimSpace(b))
	if a == "" || b == "" {
		return a == b
	}
	return strings.Contains(a, b) || strings.Contains(b, a)
}
