// Package transaction records and lists money movements.
package transaction

import (
	"context"
	"errors"
	"fmt"
	"regexp"
	"strings"
	"time"
	"unicode/utf8"

	"snapkas/api/internal/domain"
)

const (
	maxPage = 10_000
)

var uuidPattern = regexp.MustCompile(`^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$`)

// ErrInvalid marks input the caller has to fix.
var (
	ErrInvalid = errors.New("invalid transaction")
	// ErrNotFound covers both a missing row and another user's row.
	ErrNotFound = errors.New("transaction not found")
)

// Store keeps transactions, always per user.
type Store interface {
	Create(ctx context.Context, userID string, t domain.Transaction) error
	Near(ctx context.Context, userID string, near NearRange) ([]Saved, error)
	// CreateAll saves every entry or none. refuse sees what Near finds, while no
	// other request of the user can save.
	CreateAll(ctx context.Context, userID string, entries []domain.Transaction, near NearRange, refuse func(saved []Saved) error) error
	List(ctx context.Context, userID string, f domain.Filter, page int) (domain.Page, error)
	Stats(ctx context.Context, userID string, from, to time.Time) (domain.Stats, error)
	Update(ctx context.Context, userID string, t domain.Transaction) error
	Delete(ctx context.Context, userID, id string) error
	Categories(ctx context.Context, userID string) ([]domain.Category, error)
	Places(ctx context.Context, userID string) ([]domain.Place, error)
	Habits(ctx context.Context, userID string, since time.Time) (domain.Habits, error)
	// Weeks totals each category of spending from monday to today, and in the
	// same days of the normalWeeks weeks before. The second number is how many
	// of those weeks have entries at all.
	Weeks(ctx context.Context, userID string, monday, today time.Time) ([]WeekTotal, int, error)
}

// NearRange picks the entries that new ones are compared with.
type NearRange struct {
	From, To time.Time
	Amounts  []int64
}

// Service applies the rules before anything reaches the store.
type Service struct{ store Store }

// NewService returns a Service on top of store.
func NewService(store Store) *Service { return &Service{store: store} }

// Create validates and saves t. Saving the same ID again changes nothing.
func (s *Service) Create(ctx context.Context, userID string, t domain.Transaction) error {
	t.Merchant = strings.TrimSpace(t.Merchant)
	t.Source = strings.TrimSpace(t.Source)
	if err := validate(t); err != nil {
		return err
	}
	return s.store.Create(ctx, userID, t)
}

// Search is what a caller asks to see, as typed.
type Search struct {
	From, To, Query, Type, CategoryID string
}

// List returns one page of the matches, newest first. Pages start at 1.
func (s *Service) List(ctx context.Context, userID string, search Search, page int) (domain.Page, error) {
	from, to, err := ParseRange(search.From, search.To)
	if err != nil {
		return domain.Page{}, err
	}
	f := domain.Filter{From: from, To: to, Query: strings.TrimSpace(search.Query), Type: domain.Type(search.Type), CategoryID: search.CategoryID}
	switch {
	case page < 1 || page > maxPage:
		return domain.Page{}, fmt.Errorf("%w: page is out of range", ErrInvalid)
	case utf8.RuneCountInString(f.Query) > domain.MaxTextLength:
		return domain.Page{}, fmt.Errorf("%w: search is at most 100 characters", ErrInvalid)
	case f.Type != "" && !knownType(f.Type):
		return domain.Page{}, fmt.Errorf("%w: type must be expense, income or moved", ErrInvalid)
	case f.CategoryID != "" && !uuidPattern.MatchString(f.CategoryID):
		return domain.Page{}, fmt.Errorf("%w: unknown category", ErrInvalid)
	}
	return s.store.List(ctx, userID, f, page)
}

// Stats totals a range of dates.
func (s *Service) Stats(ctx context.Context, userID, from, to string) (domain.Stats, error) {
	start, end, err := ParseRange(from, to)
	if err != nil {
		return domain.Stats{}, err
	}
	return s.store.Stats(ctx, userID, start, end)
}

// Update replaces the user's transaction with the same ID.
func (s *Service) Update(ctx context.Context, userID string, t domain.Transaction) error {
	t.Merchant = strings.TrimSpace(t.Merchant)
	t.Source = strings.TrimSpace(t.Source)
	if err := validate(t); err != nil {
		return err
	}
	return s.store.Update(ctx, userID, t)
}

// Delete removes the user's transaction.
func (s *Service) Delete(ctx context.Context, userID, id string) error {
	if !uuidPattern.MatchString(id) {
		return ErrNotFound
	}
	return s.store.Delete(ctx, userID, id)
}

// maxDays is a leap year: the longest range any screen shows.
const maxDays = 366

// ParseRange reads two "YYYY-MM-DD" dates, both included.
func ParseRange(from, to string) (time.Time, time.Time, error) {
	start, errFrom := time.Parse(time.DateOnly, from)
	end, errTo := time.Parse(time.DateOnly, to)
	switch {
	case errFrom != nil || errTo != nil:
		return start, end, fmt.Errorf("%w: from and to must be YYYY-MM-DD", ErrInvalid)
	case end.Before(start) || end.Sub(start) >= maxDays*24*time.Hour:
		return start, end, fmt.Errorf("%w: a range is 1 to %d days", ErrInvalid, maxDays)
	}
	return start, end, nil
}

// Categories returns the user's categories.
func (s *Service) Categories(ctx context.Context, userID string) ([]domain.Category, error) {
	return s.store.Categories(ctx, userID)
}

// Places returns what the user chose for each place, the newest first.
func (s *Service) Places(ctx context.Context, userID string) ([]domain.Place, error) {
	return s.store.Places(ctx, userID)
}

// habitDays is how far back "often" looks: far enough to see a habit, near
// enough to forget an old one.
const habitDays = 90

// Habits returns what makes the next entry shorter to write.
func (s *Service) Habits(ctx context.Context, userID string) (domain.Habits, error) {
	return s.store.Habits(ctx, userID, time.Now().AddDate(0, 0, -habitDays))
}

func knownType(t domain.Type) bool {
	return t == domain.Expense || t == domain.Income || t == domain.Moved
}

func validate(t domain.Transaction) error {
	invalid := func(reason string) error { return fmt.Errorf("%w: %s", ErrInvalid, reason) }
	switch {
	case !uuidPattern.MatchString(t.ID):
		return invalid("id must be a UUID")
	case !knownType(t.Type):
		return invalid("type must be expense, income or moved")
	case t.Amount <= 0 || t.Amount > domain.MaxAmount:
		return invalid("amount is out of range")
	case t.Merchant == "" || utf8.RuneCountInString(t.Merchant) > domain.MaxTextLength:
		return invalid("merchant is required, at most 100 characters")
	case utf8.RuneCountInString(t.Source) > domain.MaxTextLength:
		return invalid("source is at most 100 characters")
	case t.Type == domain.Moved && t.CategoryID != "":
		return invalid("moved money has no category")
	case t.Type != domain.Moved && !uuidPattern.MatchString(t.CategoryID):
		return invalid("category is required")
	}
	if _, err := parseDate(t.Date); err != nil {
		return err
	}
	return nil
}

// The years an entry can be in. A slip of the finger on a date field gives
// years such as 0206.
const firstYear, lastYear = 1970, 2100

func parseDate(text string) (time.Time, error) {
	date, err := time.Parse(time.DateOnly, text)
	if err != nil || date.Year() < firstYear || date.Year() > lastYear {
		return date, fmt.Errorf("%w: date must be YYYY-MM-DD, from %d to %d", ErrInvalid, firstYear, lastYear)
	}
	return date, nil
}
