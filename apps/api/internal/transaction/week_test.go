package transaction_test

import (
	"context"
	"testing"

	"snapkas/api/internal/auth"
	"snapkas/api/internal/domain"
	"snapkas/api/internal/testdb"
	"snapkas/api/internal/transaction"
)

func TestWeekNamesTheBiggestDifferenceFromANormalOne(t *testing.T) {
	ctx := context.Background()
	pool := testdb.New(t)
	service := transaction.NewService(transaction.NewRepository(pool))
	user, err := auth.NewRepository(pool).CreateUser(ctx, "week@example.com", "")
	if err != nil {
		t.Fatal(err)
	}
	list, err := service.Categories(ctx, user.ID)
	if err != nil {
		t.Fatal(err)
	}
	idOf := map[string]string{}
	for _, c := range list {
		idOf[c.Name] = c.ID
	}
	n := 0
	spend := func(date, category string, amount domain.Rupiah) {
		t.Helper()
		n++
		if err := service.Create(ctx, user.ID, domain.Transaction{ID: uuid(9000 + n), Type: domain.Expense, Amount: amount, Merchant: "x", Date: date, CategoryID: idOf[category]}); err != nil {
			t.Fatal(err)
		}
	}
	week := func(today string) domain.Week {
		t.Helper()
		w, err := service.Week(ctx, user.ID, today)
		if err != nil {
			t.Fatal(err)
		}
		return w
	}
	// Thursday 31 December; the week began on Monday the 28th.
	const thursday = "2026-12-31"
	if w := week(thursday); w.Spent != 0 || w.Difference != nil {
		t.Errorf("a new account: %+v", w)
	}

	spend("2026-12-21", "Food & drink", 100_000)
	spend("2026-12-28", "Food & drink", 900_000)
	if w := week(thursday); w.Spent != 900_000 || w.Difference != nil {
		t.Errorf("one week before is no normal week: %+v", w)
	}

	spend("2026-12-16", "Food & drink", 300_000)
	spend("2026-12-18", "Food & drink", 5_000_000) // a Friday: this week has not come that far
	spend("2026-12-22", "Transport", 40_000)
	spend("2026-12-30", "Transport", 25_000)
	want := domain.WeekDifference{CategoryID: idOf["Food & drink"], Spent: 900_000, Usual: 200_000}
	if w := week(thursday); w.Spent != 925_000 || w.Difference == nil || *w.Difference != want {
		t.Errorf("week = %+v, difference %+v", w, w.Difference)
	}

	// Less than usual is a difference too, and one that is missing altogether.
	spend("2026-12-14", "Shopping", 4_000_000)
	want = domain.WeekDifference{CategoryID: idOf["Shopping"], Spent: 0, Usual: 2_000_000}
	if w := week(thursday); w.Difference == nil || *w.Difference != want {
		t.Errorf("difference = %+v", w.Difference)
	}
}
