package transaction_test

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"sync"
	"testing"

	"snapkas/api/internal/auth"
	"snapkas/api/internal/domain"
	"snapkas/api/internal/testdb"
	"snapkas/api/internal/transaction"
)

func uuid(n int) string { return fmt.Sprintf("00000000-0000-4000-8000-%012x", n) }

// account is a new user with a service of their own.
func account(t *testing.T) (*transaction.Service, *transaction.Repository, string, string) {
	t.Helper()
	pool := testdb.New(t)
	repo := transaction.NewRepository(pool)
	owner, err := auth.NewRepository(pool).CreateUser(context.Background(), "owner@example.com", "")
	if err != nil {
		t.Fatal(err)
	}
	return transaction.NewService(repo), repo, owner.ID, categoryOf(t, repo, owner.ID, domain.Expense)
}

func count(t *testing.T, repo *transaction.Repository, user string) int {
	t.Helper()
	page, err := repo.List(context.Background(), user, december, 1)
	if err != nil {
		t.Fatal(err)
	}
	return len(page.Transactions)
}

func TestCreateAllSavesEveryRowOrNone(t *testing.T) {
	ctx := context.Background()
	service, repo, owner, food := account(t)
	coffee := transaction.New{Transaction: sample(uuid(1), food, "2026-12-30")}
	second := transaction.New{Transaction: sample(uuid(2), food, "2026-12-30")}
	topUp := transaction.New{Transaction: domain.Transaction{ID: uuid(3), Type: domain.Moved, Amount: 200000, Merchant: "Top Up GoPay", Date: "2026-12-29", Source: "BCA"}}
	history := []transaction.New{coffee, second, topUp}

	foreign := coffee
	foreign.ID, foreign.CategoryID = uuid(4), uuid(99)
	if err := service.CreateAll(ctx, owner, append(history, foreign)); !errors.Is(err, transaction.ErrInvalid) || count(t, repo, owner) != 0 {
		t.Fatalf("one bad category: err = %v, %d saved", err, count(t, repo, owner))
	}

	// The second save stands for a lost answer or a double press.
	for range 2 {
		if err := service.CreateAll(ctx, owner, history); err != nil || count(t, repo, owner) != 3 {
			t.Fatalf("err = %v, %d saved, want 3", err, count(t, repo, owner))
		}
	}

	stats, err := repo.Stats(ctx, owner, december.From, december.To)
	if err != nil || len(stats.Days) != 1 || stats.Days[0].Spent != 50000 || stats.Days[0].Income != 0 || len(stats.Categories) != 1 {
		t.Errorf("moved money must be in no total: %+v, %v", stats, err)
	}
	moved := december
	moved.Type = domain.Moved
	if page, err := repo.List(ctx, owner, moved, 1); err != nil || len(page.Transactions) != 1 || page.DayTotals["2026-12-29"] != (domain.Amounts{}) {
		t.Errorf("moved money in the list: %+v, %v", page, err)
	}

	// The same picture again, so with new ids.
	again := make([]transaction.New, len(history))
	for i, e := range history {
		e.ID = uuid(10 + i)
		again[i] = e
	}
	var duplicate *transaction.DuplicateError
	if err := service.CreateAll(ctx, owner, again); !errors.As(err, &duplicate) || len(duplicate.Matches) != 3 || count(t, repo, owner) != 3 {
		t.Fatalf("the same picture again: %v, %d saved", err, count(t, repo, owner))
	}
	if matches, err := service.Matches(ctx, owner, again); err != nil || len(matches) != 3 || !matches[0].Same || !matches[0].Saved {
		t.Errorf("matches = %+v, %v", matches, err)
	}
	if matches, err := service.Matches(ctx, otherUser, again); err != nil || len(matches) != 0 {
		t.Errorf("another account's entries show: %+v, %v", matches, err)
	}
	// One coffee of two is saved. Leaving it out must not turn the other one,
	// which is new, into a duplicate.
	third := history[0]
	third.ID = uuid(20)
	leave := again[0]
	leave.Leave = true
	leave2 := again[1]
	leave2.Leave = true
	if err := service.CreateAll(ctx, owner, []transaction.New{leave, leave2, third}); err != nil || count(t, repo, owner) != 4 {
		t.Errorf("a third coffee next to two known ones: %v, %d saved", err, count(t, repo, owner))
	}
	again[0].Anyway = true
	if err := service.CreateAll(ctx, owner, again[:1]); err != nil || count(t, repo, owner) != 5 {
		t.Errorf("saving it anyway: %v, %d saved", err, count(t, repo, owner))
	}
}

func TestCreateAllNeverTouchesAnotherAccount(t *testing.T) {
	ctx := context.Background()
	pool := testdb.New(t)
	repo := transaction.NewRepository(pool)
	service := transaction.NewService(repo)
	users := auth.NewRepository(pool)
	owner, err := users.CreateUser(ctx, "owner@example.com", "")
	if err != nil {
		t.Fatal(err)
	}
	thief, err := users.CreateUser(ctx, "thief@example.com", "")
	if err != nil {
		t.Fatal(err)
	}
	mine := sample(uuid(1), categoryOf(t, repo, owner.ID, domain.Expense), "2026-12-30")
	if err := repo.Create(ctx, owner.ID, mine); err != nil {
		t.Fatal(err)
	}
	stolen := sample(uuid(1), categoryOf(t, repo, thief.ID, domain.Expense), "2026-12-30")
	stolen.Amount = 1
	fresh := stolen
	fresh.ID = uuid(2)
	if err := service.CreateAll(ctx, thief.ID, []transaction.New{{Transaction: fresh}, {Transaction: stolen, Photo: 1, Anyway: true}}); !errors.Is(err, transaction.ErrNotFound) {
		t.Errorf("err = %v, want ErrNotFound", err)
	}
	if count(t, repo, thief.ID) != 0 {
		t.Error("the rest of a refused save was kept")
	}
	if page, err := repo.List(ctx, owner.ID, december, 1); err != nil || page.Transactions[0].Amount != mine.Amount {
		t.Errorf("the owner's entry changed: %+v, %v", page, err)
	}
}

func TestTwoTabsSaveOnePictureOnce(t *testing.T) {
	service, repo, owner, food := account(t)
	const tabs = 4
	var wait sync.WaitGroup
	for tab := range tabs {
		wait.Go(func() {
			// Each tab read the picture itself, so its rows have ids of their own.
			err := service.CreateAll(context.Background(), owner, []transaction.New{{Transaction: sample(uuid(100+tab), food, "2026-12-30")}})
			var duplicate *transaction.DuplicateError
			if err != nil && !errors.As(err, &duplicate) {
				t.Errorf("tab %d: %v", tab, err)
			}
		})
	}
	wait.Wait()
	if got := count(t, repo, owner); got != 1 {
		t.Errorf("%d entries saved, want 1", got)
	}
}

func TestCreateAllRefusesBadLists(t *testing.T) {
	good := transaction.New{Transaction: sample(uuid(1), uuid(2), "2026-12-30")}
	with := func(change func(*transaction.New)) transaction.New { e := good; change(&e); return e }
	many := make([]transaction.New, transaction.MaxEntries+1)
	for i := range many {
		many[i] = with(func(e *transaction.New) { e.ID = uuid(i) })
	}
	for name, list := range map[string][]transaction.New{
		"nothing":      {},
		"all left out": {with(func(e *transaction.New) { e.Leave = true })},
		"too many":     many,
		"the same id":  {good, good},
		"no amount":    {with(func(e *transaction.New) { e.Amount = 0 })},
		"unknown type": {with(func(e *transaction.New) { e.Type = "gift" })},
		"bad date":     {with(func(e *transaction.New) { e.Date = "0001-01-01" })},
		"long name":    {with(func(e *transaction.New) { e.Merchant = strings.Repeat("a", 101) })},
	} {
		service := transaction.NewService(&spyStore{}) // its other methods panic
		if err := service.CreateAll(context.Background(), otherUser, list); !errors.Is(err, transaction.ErrInvalid) {
			t.Errorf("%s: save: %v", name, err)
		}
		if name == "all left out" {
			continue // there is still something to compare
		}
		if _, err := service.Matches(context.Background(), otherUser, list); !errors.Is(err, transaction.ErrInvalid) {
			t.Errorf("%s: matches: %v", name, err)
		}
	}
}

// Entries made before a change must come out of it as they were.
func TestMigrationsKeepOldEntries(t *testing.T) {
	ctx := context.Background()
	const beforeMovedMoney = 20261225090000
	pool := testdb.New(t)
	migrator := testdb.Migrator(t, pool)
	if _, err := migrator.DownTo(ctx, beforeMovedMoney); err != nil {
		t.Fatal(err)
	}
	owner, err := auth.NewRepository(pool).CreateUser(ctx, "owner@example.com", "")
	if err != nil {
		t.Fatal(err)
	}
	const all = `SELECT COALESCE(string_agg(t::text, E'\n' ORDER BY id), '') FROM (
		SELECT id, user_id, type, amount, merchant, date, category_id, source, created_at FROM transactions) t`
	if _, err := pool.Exec(ctx, `
		INSERT INTO transactions (id, user_id, type, amount, merchant, date, category_id, source)
		SELECT gen_random_uuid(), user_id, type, 25000, 'Kopi ' || name, '2026-12-30', id, 'GoPay' FROM categories WHERE user_id = $1`, owner.ID); err != nil {
		t.Fatal(err)
	}
	var before, after string
	if err := pool.QueryRow(ctx, all).Scan(&before); err != nil || before == "" {
		t.Fatalf("read the old entries: %q, %v", before, err)
	}
	if _, err := migrator.Up(ctx); err != nil {
		t.Fatal(err)
	}
	if err := pool.QueryRow(ctx, all).Scan(&after); err != nil || after != before {
		t.Errorf("entries changed: %v\n%s\n%s", err, before, after)
	}
}
