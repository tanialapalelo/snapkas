package report_test

import (
	"reflect"
	"testing"
	"time"

	"snapkas/api/internal/domain"
	"snapkas/api/internal/report"
)

func TestSummarize(t *testing.T) {
	december := time.Date(2026, 12, 1, 0, 0, 0, 0, time.UTC)
	spend := func(category, date string, amount domain.Rupiah) domain.Transaction {
		return domain.Transaction{Type: domain.Expense, CategoryID: category, Date: date, Amount: amount}
	}
	tests := []struct {
		name string
		in   []domain.Transaction
		want report.Summary
	}{
		{"nothing", nil, report.Summary{Top: []report.Spent{}}},
		{
			"top three with a tie, income apart, other months ignored, left negative",
			[]domain.Transaction{
				spend("d", "2026-12-01", 5), spend("b", "2026-12-31", 10), spend("a", "2026-12-02", 10),
				spend("c", "2026-12-03", 7), spend("c", "2026-12-04", 7),
				spend("z", "2026-11-30", 999), spend("z", "2027-01-01", 999),
				{Type: domain.Income, CategoryID: "salary", Date: "2026-12-05", Amount: 20},
			},
			report.Summary{Spent: 39, Income: 20, Left: -19, Top: []report.Spent{{"c", 14}, {"a", 10}, {"b", 10}}},
		},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			if got := report.Summarize(tc.in, december); !reflect.DeepEqual(got, tc.want) {
				t.Errorf("got %+v, want %+v", got, tc.want)
			}
		})
	}
}
