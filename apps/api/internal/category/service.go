// Package category lets the user shape the groups that money is put in. An entry
// never loses its category: one that is in use can be merged, not deleted.
package category

import (
	"context"
	"errors"
	"fmt"
	"regexp"
	"slices"
	"strings"
	"unicode"
	"unicode/utf8"

	"snapkas/api/internal/domain"
)

const (
	// MaxCategories bounds one user's list; the reader is told all of them.
	MaxCategories = 50
	maxNameLength = 40
	// maxEmojiLength leaves room for one that is made of several, as families are.
	maxEmojiLength = 12
)

var uuidPattern = regexp.MustCompile(`^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$`)

var (
	// ErrInvalid marks input the caller has to fix.
	ErrInvalid = errors.New("invalid category")
	// ErrNotFound covers both a missing category and another user's.
	ErrNotFound = errors.New("category not found")
	// ErrInUse means that entries or repeats have it.
	ErrInUse = errors.New("this category is in use, merge it into another one")
)

// Store keeps categories, always per user.
type Store interface {
	List(ctx context.Context, userID string) ([]domain.Category, error)
	Save(ctx context.Context, userID string, c domain.Category) error
	// Order puts the categories with these ids in this order.
	Order(ctx context.Context, userID string, ids []string) error
	// Merge moves everything from one category into another, and removes it.
	Merge(ctx context.Context, userID, from, into string) error
	// Delete removes one that nothing uses, and otherwise returns ErrInUse.
	Delete(ctx context.Context, userID, id string) error
}

// Service applies the rules before anything reaches the store.
type Service struct{ store Store }

// NewService returns a Service on top of store.
func NewService(store Store) *Service { return &Service{store: store} }

// Save makes the category with c.ID, or changes its name, emoji and limit.
func (s *Service) Save(ctx context.Context, userID string, c domain.Category) error {
	c.Name, c.Emoji = strings.Join(strings.Fields(c.Name), " "), strings.TrimSpace(c.Emoji)
	switch {
	case !uuidPattern.MatchString(c.ID):
		return invalid("id must be a UUID")
	case c.Type != domain.Expense && c.Type != domain.Income:
		return invalid("type must be expense or income")
	case c.Name == "" || utf8.RuneCountInString(c.Name) > maxNameLength || strings.ContainsFunc(c.Name, unicode.IsControl):
		return invalid(fmt.Sprintf("a name is required, at most %d characters", maxNameLength))
	case c.Emoji == "" || utf8.RuneCountInString(c.Emoji) > maxEmojiLength || strings.ContainsFunc(c.Emoji, isText):
		return invalid("pick one emoji")
	case c.Limit < 0 || c.Limit > domain.MaxAmount:
		return invalid("the limit is out of range")
	case c.Limit > 0 && c.Type != domain.Expense:
		return invalid("only spending has a limit")
	}
	list, err := s.store.List(ctx, userID)
	if err != nil {
		return err
	}
	isNew := true
	for _, other := range list {
		if other.ID == strings.ToLower(c.ID) {
			isNew = false
			if other.Type != c.Type {
				return invalid("a category cannot change between spending and income")
			}
			continue
		}
		if other.Type == c.Type && strings.EqualFold(other.Name, c.Name) {
			return invalid(fmt.Sprintf("there is a category %q already", other.Name))
		}
	}
	if isNew && len(list) >= MaxCategories {
		return invalid(fmt.Sprintf("at most %d categories", MaxCategories))
	}
	return s.store.Save(ctx, userID, c)
}

// Order puts the categories in the order of ids. Those not named keep their place.
func (s *Service) Order(ctx context.Context, userID string, ids []string) error {
	if len(ids) > MaxCategories || slices.ContainsFunc(ids, func(id string) bool { return !uuidPattern.MatchString(id) }) {
		return invalid("ids must be the ids of your categories")
	}
	return s.store.Order(ctx, userID, ids)
}

// Merge puts every entry of from into another category of the same type.
func (s *Service) Merge(ctx context.Context, userID, from, into string) error {
	if !uuidPattern.MatchString(from) || !uuidPattern.MatchString(into) {
		return ErrNotFound
	}
	if strings.EqualFold(from, into) {
		return invalid("choose another category to merge into")
	}
	return s.store.Merge(ctx, userID, from, into)
}

// Delete removes a category that nothing uses. The last one of a type stays,
// because every entry needs one.
func (s *Service) Delete(ctx context.Context, userID, id string) error {
	if !uuidPattern.MatchString(id) {
		return ErrNotFound
	}
	list, err := s.store.List(ctx, userID)
	if err != nil {
		return err
	}
	at := slices.IndexFunc(list, func(c domain.Category) bool { return c.ID == strings.ToLower(id) })
	if at < 0 {
		return ErrNotFound
	}
	if !slices.ContainsFunc(list, func(c domain.Category) bool { return c.Type == list[at].Type && c.ID != list[at].ID }) {
		return invalid("this is the last one, add another first")
	}
	return s.store.Delete(ctx, userID, id)
}

// isText finds what is surely no part of an emoji. Digits and # are part of some.
func isText(r rune) bool {
	return unicode.IsLetter(r) || unicode.IsControl(r) || unicode.IsSpace(r) || strings.ContainsRune(`<>&"'`, r)
}

func invalid(reason string) error { return fmt.Errorf("%w: %s", ErrInvalid, reason) }
