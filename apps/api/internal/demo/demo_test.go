package demo_test

import (
	"testing"
	"time"

	"snapkas/api/internal/demo"
	"snapkas/api/internal/domain"
)

func TestEntriesFillThreeMonthsAndStopBeforeTheQuietDays(t *testing.T) {
	for _, now := range []time.Time{
		time.Date(2026, 12, 31, 23, 59, 0, 0, time.UTC),
		time.Date(2027, 1, 1, 0, 0, 0, 0, time.UTC),
		time.Date(2027, 3, 31, 12, 0, 0, 0, time.UTC),
	} {
		for _, quiet := range []int{0, 6} {
			list := demo.Entries(now, quiet)
			last := now.AddDate(0, 0, -quiet).Format(time.DateOnly)
			months, ids := map[string]domain.Rupiah{}, map[string]bool{}
			for _, e := range list {
				if e.Date > last || e.Amount <= 0 || e.Merchant == "" || e.Category == "" || ids[e.ID] {
					t.Fatalf("%s, quiet %d: bad entry %+v", now, quiet, e)
				}
				ids[e.ID] = true
				if e.Type == domain.Income {
					months[e.Date[:7]] += e.Amount
				}
			}
			if list[len(list)-1].Date != last || len(months) < 2 {
				t.Errorf("%s, quiet %d: ends %s with income in %v", now, quiet, list[len(list)-1].Date, months)
			}
		}
	}
}

func TestTripIsStillAhead(t *testing.T) {
	trip, deposits := demo.Trip(time.Date(2026, 12, 31, 0, 0, 0, 0, time.UTC))
	if trip.Due != "2027-07" || len(deposits) != 2 || deposits[0].Date > "2026-12-31" {
		t.Errorf("%+v %+v", trip, deposits)
	}
}
