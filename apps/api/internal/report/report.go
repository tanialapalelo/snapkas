// Package report answers "am I OK this month?".
package report

import (
	"cmp"
	"slices"
	"strings"
	"time"

	"snapkas/api/internal/domain"
)

const topCategories = 3

// Spent is what went to one category.
type Spent struct {
	CategoryID string        `json:"categoryId"`
	Amount     domain.Rupiah `json:"amount"`
}

// Summary is one month in numbers. Left may be negative.
type Summary struct {
	Spent  domain.Rupiah `json:"spent"`
	Income domain.Rupiah `json:"income"`
	Left   domain.Rupiah `json:"left"`
	Top    []Spent       `json:"top"`
}

// Summarize totals the transactions dated in the month that starts at from.
func Summarize(transactions []domain.Transaction, from time.Time) Summary {
	month := from.Format("2006-01-")
	summary := Summary{Top: []Spent{}}
	byCategory := map[string]domain.Rupiah{}
	for _, t := range transactions {
		if !strings.HasPrefix(t.Date, month) {
			continue
		}
		if t.Type == domain.Income {
			summary.Income += t.Amount
			continue
		}
		summary.Spent += t.Amount
		byCategory[t.CategoryID] += t.Amount
	}
	summary.Left = summary.Income - summary.Spent

	for id, amount := range byCategory {
		summary.Top = append(summary.Top, Spent{id, amount})
	}
	// Ties are broken by id, so the order never changes between requests.
	slices.SortFunc(summary.Top, func(a, b Spent) int {
		return cmp.Or(cmp.Compare(b.Amount, a.Amount), cmp.Compare(a.CategoryID, b.CategoryID))
	})
	summary.Top = summary.Top[:min(len(summary.Top), topCategories)]
	return summary
}
