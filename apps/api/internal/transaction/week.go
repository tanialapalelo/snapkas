package transaction

import (
	"context"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"

	"snapkas/api/internal/domain"
)

const (
	// normalWeeks is how many weeks before this one make the normal week, and
	// fewestWeeks how many there must be to speak of one.
	normalWeeks = 8
	fewestWeeks = 2
	// smallDifference is not worth a sentence.
	smallDifference = 10_000
)

// WeekTotal is one category of spending: this week, and in all the weeks before
// together.
type WeekTotal struct {
	CategoryID string
	Now        int64
	Before     int64
}

// Week compares this week with the normal one, both up to the weekday of today,
// the user's own date.
func (s *Service) Week(ctx context.Context, userID, today string) (domain.Week, error) {
	day, err := parseDate(today)
	if err != nil {
		return domain.Week{}, err
	}
	monday := day.AddDate(0, 0, -(int(day.Weekday())+6)%7)
	totals, weeks, err := s.store.Weeks(ctx, userID, monday, day)
	if err != nil {
		return domain.Week{}, err
	}
	var week domain.Week
	largest := int64(smallDifference - 1)
	for _, t := range totals {
		week.Spent += domain.Rupiah(t.Now)
		if weeks < fewestWeeks {
			continue
		}
		usual := t.Before / int64(weeks)
		if apart := max(t.Now-usual, usual-t.Now); apart > largest {
			largest = apart
			week.Difference = &domain.WeekDifference{CategoryID: t.CategoryID, Spent: domain.Rupiah(t.Now), Usual: domain.Rupiah(usual)}
		}
	}
	return week, nil
}

// Weeks implements Store.
func (r *Repository) Weeks(ctx context.Context, userID string, monday, today time.Time) ([]WeekTotal, int, error) {
	from := monday.AddDate(0, 0, -7*normalWeeks)
	rows, err := r.pool.Query(ctx, `
		SELECT category_id::text,
			COALESCE(SUM(amount) FILTER (WHERE date >= $3), 0)::bigint,
			COALESCE(SUM(amount) FILTER (WHERE date < $3), 0)::bigint
		FROM transactions
		WHERE user_id = $1 AND type = 'expense' AND date >= $2 AND date <= $4
			AND (date - $2::date) % 7 <= $4::date - $3::date
		GROUP BY category_id ORDER BY category_id`, userID, from, monday, today)
	if err != nil {
		return nil, 0, fmt.Errorf("query weeks: %w", err)
	}
	totals, err := pgx.CollectRows(rows, pgx.RowToStructByPos[WeekTotal])
	if err != nil {
		return nil, 0, fmt.Errorf("read weeks: %w", err)
	}
	// Weeks before the first entry are not weeks without spending.
	var weeks int
	if err := r.pool.QueryRow(ctx, `
		SELECT COALESCE(($3::date - max(week)) / 7, 0) FROM (
			SELECT GREATEST($2::date, min(date) - (extract(isodow FROM min(date))::int - 1)) AS week
			FROM transactions WHERE user_id = $1 HAVING min(date) < $3
		) AS first`, userID, from, monday).Scan(&weeks); err != nil {
		return nil, 0, fmt.Errorf("count weeks: %w", err)
	}
	return totals, weeks, nil
}
