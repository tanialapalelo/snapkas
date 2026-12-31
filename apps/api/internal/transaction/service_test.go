package transaction_test

import (
	"context"
	"errors"
	"strings"
	"testing"

	"snapkas/api/internal/domain"
	"snapkas/api/internal/transaction"
)

type spyStore struct {
	transaction.Store
	created []domain.Transaction
}

func (s *spyStore) Create(_ context.Context, _ string, t domain.Transaction) error {
	s.created = append(s.created, t)
	return nil
}

func TestServiceCreate(t *testing.T) {
	valid := sample("11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222", "2026-12-01")
	tests := []struct {
		name   string
		change func(*domain.Transaction)
		ok     bool
	}{
		{"valid", func(*domain.Transaction) {}, true},
		{"zero amount", func(t *domain.Transaction) { t.Amount = 0 }, false},
		{"negative amount", func(t *domain.Transaction) { t.Amount = -1 }, false},
		{"bad id", func(t *domain.Transaction) { t.ID = "1" }, false},
		{"bad type", func(t *domain.Transaction) { t.Type = "gift" }, false},
		{"blank merchant", func(t *domain.Transaction) { t.Merchant = "  " }, false},
		{"long merchant", func(t *domain.Transaction) { t.Merchant = strings.Repeat("a", 101) }, false},
		{"impossible date", func(t *domain.Transaction) { t.Date = "2026-02-30" }, false},
		{"slip in the year", func(t *domain.Transaction) { t.Date = "0206-12-01" }, false},
		{"moved money", func(t *domain.Transaction) { t.Type, t.CategoryID = domain.Moved, "" }, true},
		{"moved money with a category", func(t *domain.Transaction) { t.Type = domain.Moved }, false},
		{"no category", func(t *domain.Transaction) { t.CategoryID = "" }, false},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			tx := valid
			tc.change(&tx)
			store := &spyStore{}

			err := transaction.NewService(store).Create(context.Background(), otherUser, tx)

			if tc.ok != (err == nil) || (!tc.ok && !errors.Is(err, transaction.ErrInvalid)) {
				t.Errorf("err = %v, want ok %v", err, tc.ok)
			}
			if tc.ok != (len(store.created) == 1) {
				t.Errorf("stored %d rows, want stored %v", len(store.created), tc.ok)
			}
		})
	}
}
