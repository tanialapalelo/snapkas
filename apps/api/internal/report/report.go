// Package report turns a period's totals into the facts Claude writes about.
package report

import (
	"context"
	"fmt"
	"strings"
	"time"

	"snapkas/api/internal/domain"
)

// Writer words the facts. It sees totals only: no photo, shop or account.
type Writer interface {
	Write(ctx context.Context, facts string) (string, error)
}

// Period is what a summary covers.
type Period string

// The periods the report screen has.
const (
	Month Period = "month"
	Year  Period = "year"
)

// Ranges returns the dates a summary is about, up to today, and the dates it is
// compared with: the same days of the month or year before.
func Ranges(period Period, today time.Time) (from, to, beforeFrom, beforeTo time.Time) {
	year, month, day := today.Date()
	date := func(y int, m time.Month, d int) time.Time { return time.Date(y, m, d, 0, 0, 0, 0, time.UTC) }
	// The 31st has no counterpart in a shorter month: stop at its last day.
	clamped := func(y int, m time.Month) time.Time {
		return date(y, m, min(day, date(y, m+1, 0).Day()))
	}
	if period == Year {
		return date(year, 1, 1), today, date(year-1, 1, 1), clamped(year-1, month)
	}
	return date(year, month, 1), today, date(year, month-1, 1), clamped(year, month-1)
}

// Facts lists the numbers in plain lines.
func Facts(period Period, from, to time.Time, now, before domain.Stats, categories []domain.Category) string {
	var b strings.Builder
	spent, income := total(now)
	beforeSpent, beforeIncome := total(before)
	fmt.Fprintf(&b, "Currency: Indonesian rupiah. Period: %s %s to %s.\n", period, from.Format(time.DateOnly), to.Format(time.DateOnly))
	fmt.Fprintf(&b, "Spent %d, income %d.\n", spent, income)
	if beforeSpent == 0 && beforeIncome == 0 {
		b.WriteString("Nothing was recorded in the period before, so there is nothing to compare with.\n")
	} else {
		fmt.Fprintf(&b, "Same days of the %s before: spent %d, income %d.\n", period, beforeSpent, beforeIncome)
	}

	earlier := map[string]domain.Rupiah{}
	for _, c := range before.Categories {
		earlier[c.CategoryID] = c.Amount
	}
	names := map[string]string{}
	for _, c := range categories {
		names[c.ID] = c.Name
	}
	b.WriteString("Spent by category (now, before):\n")
	for _, c := range now.Categories {
		fmt.Fprintf(&b, "- %s: %d, %d\n", names[c.CategoryID], c.Amount, earlier[c.CategoryID])
	}

	if period == Year {
		months := map[string]domain.Amounts{}
		for _, day := range now.Days {
			sum := months[day.Date[:7]]
			sum.Spent += day.Spent
			sum.Income += day.Income
			months[day.Date[:7]] = sum
		}
		b.WriteString("By month (spent, income):\n")
		for m := from; !m.After(to); m = m.AddDate(0, 1, 0) {
			key := m.Format("2006-01")
			fmt.Fprintf(&b, "- %s: %d, %d\n", key, months[key].Spent, months[key].Income)
		}
	}
	return b.String()
}

func total(stats domain.Stats) (spent, income domain.Rupiah) {
	for _, day := range stats.Days {
		spent += day.Spent
		income += day.Income
	}
	return spent, income
}
