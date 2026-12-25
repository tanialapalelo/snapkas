package report

import (
	"strings"
	"testing"
	"time"

	"snapkas/api/internal/domain"
)

func TestRanges(t *testing.T) {
	for _, tc := range []struct {
		period Period
		today  string
		want   string
	}{
		{Month, "2026-12-17", "2026-12-01 2026-12-17 2026-11-01 2026-11-17"},
		{Month, "2026-03-31", "2026-03-01 2026-03-31 2026-02-01 2026-02-28"},
		{Month, "2027-01-05", "2027-01-01 2027-01-05 2026-12-01 2026-12-05"},
		{Year, "2028-02-29", "2028-01-01 2028-02-29 2027-01-01 2027-02-28"},
	} {
		today, err := time.Parse(time.DateOnly, tc.today)
		if err != nil {
			t.Fatal(err)
		}
		from, to, beforeFrom, beforeTo := Ranges(tc.period, today)
		var got []string
		for _, d := range []time.Time{from, to, beforeFrom, beforeTo} {
			got = append(got, d.Format(time.DateOnly))
		}
		if strings.Join(got, " ") != tc.want {
			t.Errorf("%s %s = %v, want %s", tc.period, tc.today, got, tc.want)
		}
	}
}

func TestFacts(t *testing.T) {
	now := domain.Stats{
		Days:       []domain.Day{{Date: "2026-12-02", Amounts: domain.Amounts{Spent: 700, Income: 900}}},
		Categories: []domain.CategoryTotal{{CategoryID: "f", Amount: 700}},
	}
	from := time.Date(2026, 12, 1, 0, 0, 0, 0, time.UTC)
	got := Facts(Month, from, from.AddDate(0, 0, 16), now, domain.Stats{}, []domain.Category{{ID: "f", Name: "Food"}})
	for _, want := range []string{"Spent 700, income 900.", "- Food: 700, 0", "nothing to compare with"} {
		if !strings.Contains(got, want) {
			t.Errorf("facts lack %q:\n%s", want, got)
		}
	}
}
