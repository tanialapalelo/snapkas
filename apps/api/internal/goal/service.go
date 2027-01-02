// Package goal keeps what the user is saving for.
package goal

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

// MaxGoals bounds one user's list.
const MaxGoals = 20

var uuidPattern = regexp.MustCompile(`^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$`)

var (
	// ErrInvalid marks input the caller has to fix.
	ErrInvalid = errors.New("invalid goal")
	// ErrNotFound covers both a missing goal and another user's.
	ErrNotFound = errors.New("goal not found")
)

// Store keeps goals, always per user.
type Store interface {
	List(ctx context.Context, userID string) ([]domain.Goal, error)
	Save(ctx context.Context, userID string, g domain.Goal) error
	Delete(ctx context.Context, userID, id string) error
	Deposit(ctx context.Context, userID, goalID string, d domain.Deposit) error
	Undo(ctx context.Context, userID, goalID, depositID string) error
}

// Service applies the rules before anything reaches the store.
type Service struct{ store Store }

// NewService returns a Service on top of store.
func NewService(store Store) *Service { return &Service{store: store} }

// List returns the user's goals, the soonest due first.
func (s *Service) List(ctx context.Context, userID string) ([]domain.Goal, error) {
	return s.store.List(ctx, userID)
}

// Save creates the goal with g.ID, or rewrites it. A retry changes nothing.
func (s *Service) Save(ctx context.Context, userID string, g domain.Goal) error {
	g.Name = strings.TrimSpace(g.Name)
	switch {
	case !uuidPattern.MatchString(g.ID):
		return invalid("id must be a UUID")
	case g.Name == "" || utf8.RuneCountInString(g.Name) > domain.MaxTextLength:
		return invalid("name is required, at most 100 characters")
	case g.Target <= 0 || g.Target > domain.MaxAmount:
		return invalid("target is out of range")
	}
	if g.Due != "" {
		if due, err := time.Parse("2006-01", g.Due); err != nil || !knownYear(due) {
			return invalid("due must be YYYY-MM, from 1970 to 2100, or empty")
		}
	}
	return s.store.Save(ctx, userID, g)
}

// Delete removes the goal and its deposits.
func (s *Service) Delete(ctx context.Context, userID, id string) error {
	if !uuidPattern.MatchString(id) {
		return ErrNotFound
	}
	return s.store.Delete(ctx, userID, id)
}

// Deposit puts money towards a goal. The same deposit ID counts once.
func (s *Service) Deposit(ctx context.Context, userID, goalID string, d domain.Deposit) error {
	if !uuidPattern.MatchString(goalID) {
		return ErrNotFound
	}
	switch {
	case !uuidPattern.MatchString(d.ID):
		return invalid("id must be a UUID")
	case d.Amount <= 0 || d.Amount > domain.MaxAmount:
		return invalid("amount is out of range")
	}
	if day, err := time.Parse(time.DateOnly, d.Date); err != nil || !knownYear(day) {
		return invalid("date must be YYYY-MM-DD, from 1970 to 2100")
	}
	return s.store.Deposit(ctx, userID, goalID, d)
}

// Undo takes one deposit back.
func (s *Service) Undo(ctx context.Context, userID, goalID, depositID string) error {
	if !uuidPattern.MatchString(goalID) || !uuidPattern.MatchString(depositID) {
		return ErrNotFound
	}
	return s.store.Undo(ctx, userID, goalID, depositID)
}

// knownYear refuses a slip of the finger, such as the year 0206.
func knownYear(day time.Time) bool { return day.Year() >= 1970 && day.Year() <= 2100 }

func invalid(reason string) error { return fmt.Errorf("%w: %s", ErrInvalid, reason) }
