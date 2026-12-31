package repeat

import "time"

// Every is how often something comes back.
type Every string

// The steps a repeat can have.
const (
	Week  Every = "week"
	Month Every = "month"
	Year  Every = "year"
)

// on returns the nth time after starts, which is n = 0. A day that a month does
// not have, such as the 31st of June, is its last day, and the next month
// starts from the 31st again.
func on(starts time.Time, every Every, n int) time.Time {
	year, month, day := starts.Date()
	switch every {
	case Week:
		return starts.AddDate(0, 0, 7*n)
	case Year:
		year += n
	default:
		month += time.Month(n)
	}
	last := time.Date(year, month+1, 0, 0, 0, 0, 0, time.UTC)
	return time.Date(year, month, min(day, last.Day()), 0, 0, 0, 0, time.UTC)
}

// between returns the days it falls on after one date, up to and including
// another, at most limit of them.
func between(starts time.Time, every Every, after, until time.Time, limit int) []time.Time {
	var days []time.Time
	for n := skipped(starts, every, after); len(days) < limit; n++ {
		day := on(starts, every, n)
		if day.After(until) {
			break
		}
		if day.After(after) {
			days = append(days, day)
		}
	}
	return days
}

// skipped is a number of times that surely lie before after, so that a repeat of
// ten years is not walked through week by week.
func skipped(starts time.Time, every Every, after time.Time) int {
	const day = 24 * time.Hour
	passed := int(after.Sub(starts) / day)
	longest := map[Every]int{Week: 7, Month: 31, Year: 366}[every]
	return max(0, passed/longest-1)
}
