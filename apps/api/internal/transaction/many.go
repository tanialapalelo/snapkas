package transaction

import (
	"context"
	"fmt"
	"slices"
	"strings"
	"unicode/utf8"

	"snapkas/api/internal/domain"
)

// MaxEntries is how many entries one save can hold: ten pictures of thirty rows.
const MaxEntries = 300

// DuplicateError says which entries are already there. Nothing was saved.
type DuplicateError struct{ Matches []Match }

func (e *DuplicateError) Error() string {
	return fmt.Sprintf("%d of these are already in Snapkas", len(e.Matches))
}

// Matches says which of the entries may be the same payment as one that is
// saved, or as one on an earlier picture. Entries may still miss a place or a
// category.
func (s *Service) Matches(ctx context.Context, userID string, entries []New) ([]Match, error) {
	near, err := nearRange(entries)
	if err != nil {
		return nil, err
	}
	saved, err := s.store.Near(ctx, userID, near)
	if err != nil {
		return nil, err
	}
	return match(entries, saved), nil
}

// CreateAll saves all entries that are not left out, or none. It refuses with a DuplicateError when one
// is already there and the user did not ask to save it anyway: another tab may
// have saved it since the page was drawn. Saving the same IDs again changes
// nothing.
func (s *Service) CreateAll(ctx context.Context, userID string, entries []New) error {
	var list []domain.Transaction
	for i := range entries {
		if entries[i].Leave {
			continue
		}
		t := &entries[i].Transaction
		t.Merchant, t.Source = strings.TrimSpace(t.Merchant), strings.TrimSpace(t.Source)
		if err := validate(*t); err != nil {
			return err
		}
		list = append(list, *t)
	}
	if len(list) == 0 {
		return fmt.Errorf("%w: nothing to save", ErrInvalid)
	}
	near, err := nearRange(entries)
	if err != nil {
		return err
	}
	return s.store.CreateAll(ctx, userID, list, near, func(saved []domain.Transaction) error {
		duplicates := slices.DeleteFunc(match(entries, saved), func(m Match) bool {
			return !m.Same || slices.ContainsFunc(entries, func(e New) bool { return e.ID == m.ID && (e.Anyway || e.Leave) })
		})
		if len(duplicates) > 0 {
			return &DuplicateError{duplicates}
		}
		return nil
	})
}

// nearRange checks what a comparison needs, and says what to compare with.
func nearRange(entries []New) (NearRange, error) {
	invalid := func(reason string) (NearRange, error) { return NearRange{}, fmt.Errorf("%w: %s", ErrInvalid, reason) }
	if len(entries) == 0 || len(entries) > MaxEntries {
		return invalid(fmt.Sprintf("send 1 to %d entries", MaxEntries))
	}
	var near NearRange
	seen := map[string]bool{}
	for _, e := range entries {
		id := strings.ToLower(e.ID)
		date, err := parseDate(e.Date)
		switch {
		case !uuidPattern.MatchString(id) || seen[id]:
			return invalid("each entry needs a UUID of its own")
		case !knownType(e.Type):
			return invalid("type must be expense, income or moved")
		case e.Amount <= 0 || e.Amount > domain.MaxAmount:
			return invalid("amount is out of range")
		case utf8.RuneCountInString(e.Merchant) > domain.MaxTextLength || utf8.RuneCountInString(e.Source) > domain.MaxTextLength:
			return invalid("a name is at most 100 characters")
		case err != nil:
			return NearRange{}, err
		}
		seen[id] = true
		if near.From.IsZero() || date.Before(near.From) {
			near.From = date
		}
		if date.After(near.To) {
			near.To = date
		}
		near.Amounts = append(near.Amounts, int64(e.Amount))
	}
	near.From, near.To = near.From.AddDate(0, 0, -1), near.To.AddDate(0, 0, 1)
	return near, nil
}
