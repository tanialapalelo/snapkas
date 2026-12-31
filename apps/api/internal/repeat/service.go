// Package repeat keeps what comes back every week, month or year. It asks on the
// day, and saves nothing without an answer.
package repeat

import (
	"context"
	"errors"
	"fmt"
	"regexp"
	"slices"
	"strings"
	"time"
	"unicode/utf8"

	"snapkas/api/internal/domain"
	"snapkas/api/internal/place"
)

// MaxRepeats bounds one user's list.
const MaxRepeats = 100

// recordedDays is how far from its day a payment may be saved already.
const recordedDays = 5

var uuidPattern = regexp.MustCompile(`^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$`)

var (
	// ErrInvalid marks input the caller has to fix.
	ErrInvalid = errors.New("invalid repeat")
	// ErrNotFound covers both a missing repeat and another user's.
	ErrNotFound = errors.New("repeat not found")
	// ErrAnswered means that this day was answered before, maybe in another tab.
	ErrAnswered = errors.New("this one is answered already")
)

// Store keeps repeats, always per user.
type Store interface {
	List(ctx context.Context, userID string) ([]domain.Repeat, error)
	Save(ctx context.Context, userID string, r domain.Repeat) error
	Delete(ctx context.Context, userID, id string) error
	// Answer moves the repeat on to day and saves entry, if there is one, in one
	// step. check sees the repeat as it is, while nobody else can answer it.
	Answer(ctx context.Context, userID, id string, day time.Time, entry *domain.Transaction, check func(domain.Repeat) error) error
	// Entries returns what was saved with one of the amounts, dated from..to.
	Entries(ctx context.Context, userID string, amounts []int64, from, to time.Time) ([]domain.Transaction, error)
	// Monthly returns what came once a month, at least three months in a row,
	// around the same day for about the same amount, and does not repeat yet.
	Monthly(ctx context.Context, userID string, today time.Time) ([]domain.Repeat, error)
	// Declined returns the places the user said no to.
	Declined(ctx context.Context, userID string) ([]string, error)
	Decline(ctx context.Context, userID, key string) error
}

// Service applies the rules before anything reaches the store.
type Service struct{ store Store }

// NewService returns a Service on top of store.
func NewService(store Store) *Service { return &Service{store: store} }

// Upcoming returns what comes back and what of it waits for an answer today,
// the user's own date.
func (s *Service) Upcoming(ctx context.Context, userID, today string) (domain.Upcoming, error) {
	now, err := parseDate(today)
	if err != nil {
		return domain.Upcoming{}, err
	}
	list, err := s.store.List(ctx, userID)
	if err != nil {
		return domain.Upcoming{}, err
	}
	entries, err := s.entriesFor(ctx, userID, list, now)
	if err != nil {
		return domain.Upcoming{}, err
	}
	up := domain.Upcoming{Repeats: list, Due: []domain.Due{}}
	first := time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, time.UTC)
	last := first.AddDate(0, 1, -1)
	taken := map[string]bool{}
	for _, r := range list {
		starts, answered := date(r.Starts), date(r.Answered)
		// Five weeks at most, and the days that waited longer count in no month.
		for i, day := range between(starts, Every(r.Every), answered, last, 60) {
			recorded := recordedAs(r, day, entries, taken)
			if i == 0 && !day.After(now) {
				up.Due = append(up.Due, domain.Due{RepeatID: r.ID, Date: day.Format(time.DateOnly), Recorded: recorded})
			}
			if day.Before(first) || recorded != nil {
				continue
			}
			switch r.Type {
			case domain.Expense:
				up.ToPay += r.Amount
			case domain.Income:
				up.ToCome += r.Amount
			}
		}
	}
	slices.SortStableFunc(up.Due, func(a, b domain.Due) int { return strings.Compare(a.Date, b.Date) })
	if up.Suggestion, err = s.suggestion(ctx, userID, list, now); err != nil {
		return domain.Upcoming{}, err
	}
	return up, nil
}

func (s *Service) entriesFor(ctx context.Context, userID string, list []domain.Repeat, now time.Time) ([]domain.Transaction, error) {
	if len(list) == 0 {
		return nil, nil
	}
	oldest := now
	var amounts []int64
	for _, r := range list {
		amounts = append(amounts, int64(r.Amount))
		if day := date(r.Answered); day.Before(oldest) {
			oldest = day
		}
	}
	return s.store.Entries(ctx, userID, amounts, oldest.AddDate(0, 0, -recordedDays), now.AddDate(0, 1, recordedDays))
}

// recordedAs finds the entry that already stands for this day. One entry stands
// for one day.
func recordedAs(r domain.Repeat, day time.Time, entries []domain.Transaction, taken map[string]bool) *domain.Transaction {
	for _, e := range entries {
		if taken[e.ID] || e.Type != r.Type || e.Amount != r.Amount || !place.Alike(e.Merchant, r.Merchant) {
			continue
		}
		// The entry of the time before is not this one.
		if e.Date <= r.Answered || date(e.Date).Sub(day).Abs() > recordedDays*24*time.Hour {
			continue
		}
		taken[e.ID] = true
		return &e
	}
	return nil
}

func (s *Service) suggestion(ctx context.Context, userID string, list []domain.Repeat, now time.Time) (*domain.Repeat, error) {
	candidates, err := s.store.Monthly(ctx, userID, now)
	if err != nil || len(candidates) == 0 {
		return nil, err
	}
	declined, err := s.store.Declined(ctx, userID)
	if err != nil {
		return nil, err
	}
	for _, c := range candidates {
		key := place.Key(c.Merchant)
		if key == "" || slices.Contains(declined, key) {
			continue
		}
		if slices.ContainsFunc(list, func(r domain.Repeat) bool { return place.Alike(r.Merchant, c.Merchant) }) {
			continue
		}
		return &c, nil
	}
	return nil, nil
}

// Save makes the repeat with r.ID, or changes it. A new one, or one with other
// days, first asks today or later: what lies in the past is not asked about.
func (s *Service) Save(ctx context.Context, userID string, r domain.Repeat, today string) error {
	r.Merchant, r.Source = strings.TrimSpace(r.Merchant), strings.TrimSpace(r.Source)
	now, err := parseDate(today)
	if err != nil {
		return err
	}
	starts, err := parseDate(r.Starts)
	if err != nil {
		return err
	}
	switch {
	case !uuidPattern.MatchString(r.ID):
		return invalid("id must be a UUID")
	case !slices.Contains([]Every{Week, Month, Year}, Every(r.Every)):
		return invalid("every must be week, month or year")
	}
	if err := validEntry(r.Type, r.Amount, r.Merchant, r.Source, r.CategoryID); err != nil {
		return err
	}
	list, err := s.store.List(ctx, userID)
	if err != nil {
		return err
	}
	r.Answered = ""
	if at := slices.IndexFunc(list, func(old domain.Repeat) bool { return old.ID == strings.ToLower(r.ID) }); at >= 0 {
		if old := list[at]; old.Starts == r.Starts && old.Every == r.Every {
			r.Answered = old.Answered
		}
	} else if len(list) >= MaxRepeats {
		return invalid(fmt.Sprintf("at most %d repeats", MaxRepeats))
	}
	if r.Answered == "" {
		r.Answered = r.Starts
		if before := between(starts, Every(r.Every), starts, now.AddDate(0, 0, -1), 1<<16); len(before) > 0 {
			r.Answered = before[len(before)-1].Format(time.DateOnly)
		}
	}
	return s.store.Save(ctx, userID, r)
}

// Delete ends a repeat. What was saved from it stays.
func (s *Service) Delete(ctx context.Context, userID, id string) error {
	if !uuidPattern.MatchString(id) {
		return ErrNotFound
	}
	return s.store.Delete(ctx, userID, id)
}

// Answer says what became of one day: entry was paid, or without one, nothing
// this time. The same answer twice counts once.
func (s *Service) Answer(ctx context.Context, userID, id, day string, entry *domain.Transaction) error {
	due, err := parseDate(day)
	if err != nil {
		return err
	}
	if !uuidPattern.MatchString(id) {
		return ErrNotFound
	}
	if entry != nil {
		entry.Merchant, entry.Source = strings.TrimSpace(entry.Merchant), strings.TrimSpace(entry.Source)
		if !uuidPattern.MatchString(entry.ID) {
			return invalid("id must be a UUID")
		}
		if err := validEntry(entry.Type, entry.Amount, entry.Merchant, entry.Source, entry.CategoryID); err != nil {
			return err
		}
		if _, err := parseDate(entry.Date); err != nil {
			return err
		}
	}
	return s.store.Answer(ctx, userID, id, due, entry, func(r domain.Repeat) error {
		if day <= r.Answered {
			return ErrAnswered
		}
		next := between(date(r.Starts), Every(r.Every), date(r.Answered), due, 1)
		if len(next) == 0 || !next[0].Equal(due) {
			return invalid("it does not fall on that day, or an earlier day comes first")
		}
		return nil
	})
}

// Decline remembers never to ask again whether a place comes back.
func (s *Service) Decline(ctx context.Context, userID, merchant string) error {
	key := place.Key(merchant)
	if key == "" || utf8.RuneCountInString(merchant) > domain.MaxTextLength {
		return invalid("name a place, at most 100 characters")
	}
	return s.store.Decline(ctx, userID, key)
}

func validEntry(way domain.Type, amount domain.Rupiah, merchant, source, category string) error {
	switch {
	case way != domain.Expense && way != domain.Income && way != domain.Moved:
		return invalid("type must be expense, income or moved")
	case amount <= 0 || amount > domain.MaxAmount:
		return invalid("amount is out of range")
	case merchant == "" || utf8.RuneCountInString(merchant) > domain.MaxTextLength:
		return invalid("merchant is required, at most 100 characters")
	case utf8.RuneCountInString(source) > domain.MaxTextLength:
		return invalid("source is at most 100 characters")
	case (way == domain.Moved) != (category == ""):
		return invalid("a category is required, except for moved money")
	case category != "" && !uuidPattern.MatchString(category):
		return invalid("unknown category")
	}
	return nil
}

func parseDate(text string) (time.Time, error) {
	d, err := time.Parse(time.DateOnly, text)
	if err != nil || d.Year() < 1970 || d.Year() > 2100 {
		return d, invalid("a date must be YYYY-MM-DD, from 1970 to 2100")
	}
	return d, nil
}

// date reads a date that the database gave.
func date(text string) time.Time {
	d, _ := time.Parse(time.DateOnly, text)
	return d
}

func invalid(reason string) error { return fmt.Errorf("%w: %s", ErrInvalid, reason) }
