package transaction_test

import (
	"context"
	"errors"
	"fmt"
	"testing"
	"time"

	"snapkas/api/internal/auth"
	"snapkas/api/internal/domain"
	"snapkas/api/internal/testdb"
	"snapkas/api/internal/transaction"
)

const (
	otherUser = "00000000-0000-4000-8000-000000000002"
)

var december = domain.Filter{
	From: time.Date(2026, 12, 1, 0, 0, 0, 0, time.UTC),
	To:   time.Date(2026, 12, 31, 0, 0, 0, 0, time.UTC),
}

func sample(id, categoryID, date string) domain.Transaction {
	return domain.Transaction{ID: id, Type: domain.Expense, Amount: 25000, Merchant: "Kopi", Date: date, CategoryID: categoryID}
}

func categoryOf(t *testing.T, repo *transaction.Repository, user string, kind domain.Type) string {
	t.Helper()
	list, err := repo.Categories(context.Background(), user)
	if err != nil {
		t.Fatal(err)
	}
	for _, c := range list {
		if c.Type == kind {
			return c.ID
		}
	}
	t.Fatalf("no %s category", kind)
	return ""
}

func TestRepository(t *testing.T) {
	ctx := context.Background()
	pool := testdb.New(t)
	repo := transaction.NewRepository(pool)
	owner, err := auth.NewRepository(pool).CreateUser(ctx, "owner@example.com", "")
	if err != nil {
		t.Fatal(err)
	}
	devUser := owner.ID
	food := categoryOf(t, repo, devUser, domain.Expense)
	older := sample("11111111-1111-4111-8111-111111111111", food, "2026-12-01")
	newer := sample("22222222-2222-4222-8222-222222222222", food, "2026-12-02")

	for _, tx := range []domain.Transaction{older, newer, newer} {
		if err := repo.Create(ctx, devUser, tx); err != nil {
			t.Fatalf("create: %v", err)
		}
	}

	page, err := repo.List(ctx, devUser, december, 1)
	got := page.Transactions
	if err != nil {
		t.Fatal(err)
	}
	if len(got) != 2 || got[0] != newer || got[1] != older {
		t.Errorf("list = %+v, want the two rows once each, newest first", got)
	}

	others, err := repo.List(ctx, otherUser, december, 1)
	if err != nil {
		t.Fatal(err)
	}
	if len(others.Transactions) != 0 {
		t.Errorf("another user sees %+v", others)
	}

	wrong := sample("33333333-3333-4333-8333-333333333333", categoryOf(t, repo, devUser, domain.Income), "2026-12-03")
	if err := repo.Create(ctx, devUser, wrong); !errors.Is(err, transaction.ErrInvalid) {
		t.Errorf("income category on an expense: err = %v, want ErrInvalid", err)
	}
}

func TestMonthBoundsPagingAndOwnership(t *testing.T) {
	ctx := context.Background()
	pool := testdb.New(t)
	repo := transaction.NewRepository(pool)
	owner, err := auth.NewRepository(pool).CreateUser(ctx, "owner@example.com", "")
	if err != nil {
		t.Fatal(err)
	}
	food := categoryOf(t, repo, owner.ID, domain.Expense)
	for i, date := range []string{"2026-11-30", "2026-12-01", "2026-12-31", "2027-01-01"} {
		id := fmt.Sprintf("00000000-0000-4000-9000-%012d", i)
		if err := repo.Create(ctx, owner.ID, sample(id, food, date)); err != nil {
			t.Fatal(err)
		}
	}
	page, err := repo.List(ctx, owner.ID, december, 1)
	if err != nil || len(page.Transactions) != 2 || page.HasMore {
		t.Errorf("december = %+v, %v", page, err)
	}
	for i := range transaction.PageSize {
		id := fmt.Sprintf("00000000-0000-4000-a000-%012d", i)
		if err := repo.Create(ctx, owner.ID, sample(id, food, "2026-12-15")); err != nil {
			t.Fatal(err)
		}
	}
	first, errFirst := repo.List(ctx, owner.ID, december, 1)
	second, errSecond := repo.List(ctx, owner.ID, december, 2)
	if errFirst != nil || errSecond != nil || len(first.Transactions) != transaction.PageSize || !first.HasMore || len(second.Transactions) != 2 {
		t.Errorf("paging: %d more=%v, then %d", len(first.Transactions), first.HasMore, len(second.Transactions))
	}

	// The day is split over both pages, and each still gets the whole total.
	want := domain.Amounts{Spent: first.Transactions[1].Amount * domain.Rupiah(transaction.PageSize)}
	if first.DayTotals["2026-12-15"] != want || second.DayTotals["2026-12-15"] != want {
		t.Errorf("day totals: %v then %v", first.DayTotals, second.DayTotals)
	}
	theirs := page.Transactions[0]
	theirs.Amount = 1
	if err := repo.Create(ctx, otherUser, theirs); err == nil {
		t.Error("another user reused the id")
	}
	// A retry with a corrected amount must not keep the old one.
	if err := repo.Create(ctx, owner.ID, theirs); err != nil {
		t.Fatal(err)
	}
	var amount int
	if err := pool.QueryRow(ctx, "SELECT amount FROM transactions WHERE id = $1", theirs.ID).Scan(&amount); err != nil || amount != 1 {
		t.Errorf("after retry: %d, %v", amount, err)
	}
	if err := repo.Update(ctx, otherUser, theirs); !errors.Is(err, transaction.ErrNotFound) {
		t.Errorf("update by another user: %v", err)
	}
	if err := repo.Delete(ctx, otherUser, theirs.ID); !errors.Is(err, transaction.ErrNotFound) {
		t.Errorf("delete by another user: %v", err)
	}
	if err := repo.Update(ctx, owner.ID, theirs); err != nil {
		t.Errorf("update: %v", err)
	}
	if err := repo.Delete(ctx, owner.ID, theirs.ID); err != nil {
		t.Errorf("delete: %v", err)
	}
}

func TestMigrationsRunDownAndUpAgain(t *testing.T) {
	ctx := context.Background()
	migrator := testdb.Migrator(t, testdb.New(t))
	if _, err := migrator.DownTo(ctx, 0); err != nil {
		t.Fatalf("down: %v", err)
	}
	if _, err := migrator.Up(ctx); err != nil {
		t.Fatalf("up again: %v", err)
	}
}

func TestFiltersAndStats(t *testing.T) {
	ctx := context.Background()
	pool := testdb.New(t)
	repo := transaction.NewRepository(pool)
	owner, err := auth.NewRepository(pool).CreateUser(ctx, "owner@example.com", "")
	if err != nil {
		t.Fatal(err)
	}
	food := categoryOf(t, repo, owner.ID, domain.Expense)
	salary := categoryOf(t, repo, owner.ID, domain.Income)
	coffee := sample("11111111-1111-4111-8111-111111111111", food, "2026-12-01")
	coffee.Source = "GoPay"
	pay := domain.Transaction{ID: "22222222-2222-4222-8222-222222222222", Type: domain.Income, Amount: 900000, Merchant: "Studio 54", Date: "2026-12-01", CategoryID: salary}
	for _, tx := range []domain.Transaction{coffee, pay} {
		if err := repo.Create(ctx, owner.ID, tx); err != nil {
			t.Fatal(err)
		}
	}

	for name, tc := range map[string]struct {
		change func(*domain.Filter)
		want   int
	}{
		"merchant, any case":   {func(f *domain.Filter) { f.Query = "kOp" }, 1},
		"source":               {func(f *domain.Filter) { f.Query = "gopay" }, 1},
		"amount with dots":     {func(f *domain.Filter) { f.Query = "Rp 25.000" }, 1},
		"digit in a name only": {func(f *domain.Filter) { f.Query = "Studio 5" }, 1},
		"no wildcard":          {func(f *domain.Filter) { f.Query = "%" }, 0},
		"type":                 {func(f *domain.Filter) { f.Type = domain.Income }, 1},
		"category":             {func(f *domain.Filter) { f.CategoryID = food }, 1},
	} {
		f := december
		tc.change(&f)
		page, err := repo.List(ctx, owner.ID, f, 1)
		if err != nil || len(page.Transactions) != tc.want {
			t.Errorf("%s: %d matches, %v, want %d", name, len(page.Transactions), err, tc.want)
		}
	}

	stats, err := repo.Stats(ctx, owner.ID, december.From, december.To)
	if err != nil {
		t.Fatal(err)
	}
	day := domain.Day{Date: "2026-12-01", Amounts: domain.Amounts{Spent: 25000, Income: 900000}}
	if len(stats.Days) != 1 || stats.Days[0] != day || len(stats.Categories) != 1 || stats.Categories[0].Amount != 25000 {
		t.Errorf("stats = %+v", stats)
	}
	theirs, err := repo.Stats(ctx, otherUser, december.From, december.To)
	if err != nil || len(theirs.Days) != 0 || len(theirs.Categories) != 0 {
		t.Errorf("another user sees %+v, %v", theirs, err)
	}
}
