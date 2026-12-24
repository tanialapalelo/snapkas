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
	"snapkas/api/internal/report"
)

const (
	maxTextLength = 100
	// maxAmount keeps amounts exact in JavaScript numbers.
	maxAmount = 1_000_000_000_000
	maxPage   = 10_000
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
	List(ctx context.Context, userID string, from time.Time, page int) (domain.Page, error)
	Month(ctx context.Context, userID string, from time.Time) ([]domain.Transaction, error)
	Update(ctx context.Context, userID string, t domain.Transaction) error
	Delete(ctx context.Context, userID, id string) error
	Categories(ctx context.Context, userID string) ([]domain.Category, error)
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

// List returns one page of a month ("2026-12"), newest first. Pages start at 1.
func (s *Service) List(ctx context.Context, userID, month string, page int) (domain.Page, error) {
	from, err := ParseMonth(month)
	if err != nil {
		return domain.Page{}, err
	}
	if page < 1 || page > maxPage {
		return domain.Page{}, fmt.Errorf("%w: page is out of range", ErrInvalid)
	}
	return s.store.List(ctx, userID, from, page)
}

// Summary totals one month.
func (s *Service) Summary(ctx context.Context, userID, month string) (report.Summary, error) {
	from, err := ParseMonth(month)
	if err != nil {
		return report.Summary{}, err
	}
	all, err := s.store.Month(ctx, userID, from)
	if err != nil {
		return report.Summary{}, err
	}
	return report.Summarize(all, from), nil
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

// ParseMonth returns the first day of a "YYYY-MM" month.
func ParseMonth(month string) (time.Time, error) {
	from, err := time.Parse("2006-01", month)
	if err != nil {
		return time.Time{}, fmt.Errorf("%w: month must be YYYY-MM", ErrInvalid)
	}
	return from, nil
}

// Categories returns the user's categories.
func (s *Service) Categories(ctx context.Context, userID string) ([]domain.Category, error) {
	return s.store.Categories(ctx, userID)
}

func validate(t domain.Transaction) error {
	invalid := func(reason string) error { return fmt.Errorf("%w: %s", ErrInvalid, reason) }
	switch {
	case !uuidPattern.MatchString(t.ID):
		return invalid("id must be a UUID")
	case t.Type != domain.Expense && t.Type != domain.Income:
		return invalid("type must be expense or income")
	case t.Amount <= 0 || t.Amount > maxAmount:
		return invalid("amount is out of range")
	case t.Merchant == "" || utf8.RuneCountInString(t.Merchant) > maxTextLength:
		return invalid("merchant is required, at most 100 characters")
	case utf8.RuneCountInString(t.Source) > maxTextLength:
		return invalid("source is at most 100 characters")
	case !uuidPattern.MatchString(t.CategoryID):
		return invalid("category is required")
	}
	if _, err := time.Parse(time.DateOnly, t.Date); err != nil {
		return invalid("date must be YYYY-MM-DD")
	}
	return nil
}
