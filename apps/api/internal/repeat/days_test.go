package repeat

import (
	"slices"
	"testing"
	"time"
)

func TestBetween(t *testing.T) {
	tests := []struct {
		name         string
		starts       string
		every        Every
		after, until string
		want         []string
	}{
		{"the 31st is the last day of a short month", "2026-12-31", Month, "2026-12-31", "2027-05-01", []string{"2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30"}},
		{"a leap year", "2027-12-30", Month, "2028-02-01", "2028-03-31", []string{"2028-02-29", "2028-03-30"}},
		{"not on the day before", "2026-12-05", Month, "2026-12-05", "2027-01-04", nil},
		{"on the day itself", "2026-12-05", Month, "2026-12-05", "2027-01-05", []string{"2027-01-05"}},
		{"weekly over the new year", "2026-12-28", Week, "2026-12-28", "2027-01-11", []string{"2027-01-04", "2027-01-11"}},
		{"yearly from 29 February", "2028-02-29", Year, "2028-02-29", "2032-03-01", []string{"2029-02-28", "2030-02-28", "2031-02-28", "2032-02-29"}},
		{"years later", "2016-01-31", Month, "2026-11-30", "2026-12-31", []string{"2026-12-31"}},
		{"many weeks later", "2016-01-04", Week, "2026-12-21", "2026-12-28", []string{"2026-12-28"}},
	}
	for _, tc := range tests {
		var got []string
		for _, day := range between(date(tc.starts), tc.every, date(tc.after), date(tc.until), 100) {
			got = append(got, day.Format(time.DateOnly))
		}
		if !slices.Equal(got, tc.want) {
			t.Errorf("%s: %v, want %v", tc.name, got, tc.want)
		}
	}
	if got := between(date("2026-01-01"), Week, date("2026-01-01"), date("2026-12-31"), 3); len(got) != 3 {
		t.Errorf("limit 3 gave %d", len(got))
	}
}
