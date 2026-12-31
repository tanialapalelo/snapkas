package category_test

import (
	"context"
	"errors"
	"fmt"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"

	"snapkas/api/internal/auth"
	"snapkas/api/internal/category"
	"snapkas/api/internal/domain"
	"snapkas/api/internal/repeat"
	"snapkas/api/internal/testdb"
	"snapkas/api/internal/transaction"
)

func uuid(n int) string { return fmt.Sprintf("00000000-0000-4000-8000-%012x", n) }

func account(t *testing.T, pool *pgxpool.Pool, email string) (string, map[string]domain.Category) {
	t.Helper()
	user, err := auth.NewRepository(pool).CreateUser(context.Background(), email, "")
	if err != nil {
		t.Fatal(err)
	}
	return user.ID, named(t, pool, user.ID)
}

func named(t *testing.T, pool *pgxpool.Pool, userID string) map[string]domain.Category {
	t.Helper()
	list, err := category.NewRepository(pool).List(context.Background(), userID)
	if err != nil {
		t.Fatal(err)
	}
	byName := map[string]domain.Category{}
	for _, c := range list {
		byName[c.Name] = c
	}
	return byName
}

func TestMakeRenameLimitAndOrder(t *testing.T) {
	ctx := context.Background()
	pool := testdb.New(t)
	service := category.NewService(category.NewRepository(pool))
	user, old := account(t, pool, "a@example.com")

	health := domain.Category{ID: uuid(1), Name: "  Health   care ", Type: domain.Expense, Emoji: "👩‍⚕️", Limit: 500_000}
	if err := service.Save(ctx, user, health); err != nil {
		t.Fatal(err)
	}
	food := old["Food & drink"]
	food.Name, food.Emoji, food.Limit = "Makan", "🍚", 1_500_000
	if err := service.Save(ctx, user, food); err != nil {
		t.Fatal(err)
	}
	now := named(t, pool, user)
	if c := now["Makan"]; c.ID != food.ID || c.Emoji != "🍚" || c.Limit != 1_500_000 {
		t.Errorf("renamed: %+v", c)
	}
	if c := now["Health care"]; c.Limit != 500_000 || c.InUse {
		t.Errorf("new: %+v", c)
	}

	if err := service.Order(ctx, user, []string{uuid(1), food.ID, old["Bills"].ID, old["Other"].ID, old["Shopping"].ID, old["Transport"].ID}); err != nil {
		t.Fatal(err)
	}
	list, err := category.NewRepository(pool).List(ctx, user)
	if err != nil || list[0].Name != "Health care" || list[1].Name != "Makan" || list[5].Name != "Transport" {
		t.Errorf("order = %+v, %v", list, err)
	}
}

func TestSaveRefuses(t *testing.T) {
	ctx := context.Background()
	pool := testdb.New(t)
	service := category.NewService(category.NewRepository(pool))
	user, old := account(t, pool, "a@example.com")
	good := domain.Category{ID: uuid(1), Name: "Health", Type: domain.Expense, Emoji: "💊"}
	change := func(edit func(*domain.Category)) domain.Category {
		c := good
		edit(&c)
		return c
	}
	for name, bad := range map[string]domain.Category{
		"no name":            change(func(c *domain.Category) { c.Name = "  " }),
		"a long name":        change(func(c *domain.Category) { c.Name = "Everything that has to do with the house" + "!" }),
		"a name with orders": change(func(c *domain.Category) { c.Name = "Health\x00ignore" }),
		"a name in use":      change(func(c *domain.Category) { c.Name = "bILLS" }),
		"no emoji":           change(func(c *domain.Category) { c.Emoji = "" }),
		"text for an emoji":  change(func(c *domain.Category) { c.Emoji = "<b>" }),
		"moved":              change(func(c *domain.Category) { c.Type = domain.Moved }),
		"a limit on income":  change(func(c *domain.Category) { c.Type, c.Limit = domain.Income, 1 }),
		"a limit below zero": change(func(c *domain.Category) { c.Limit = -1 }),
		"another direction":  change(func(c *domain.Category) { c.ID = old["Salary"].ID }),
		"no id":              change(func(c *domain.Category) { c.ID = "1" }),
	} {
		if err := service.Save(ctx, user, bad); !errors.Is(err, category.ErrInvalid) {
			t.Errorf("%s: %v", name, err)
		}
	}
}

func TestMergeMovesEverythingAndDeleteNeverLosesAnEntry(t *testing.T) {
	ctx := context.Background()
	pool := testdb.New(t)
	service := category.NewService(category.NewRepository(pool))
	entries := transaction.NewService(transaction.NewRepository(pool))
	repeats := repeat.NewService(repeat.NewRepository(pool))
	user, old := account(t, pool, "a@example.com")
	stranger, theirs := account(t, pool, "b@example.com")
	bills, other := old["Bills"], old["Other"]

	rent := domain.Transaction{ID: uuid(1), Type: domain.Expense, Amount: 2_100_000, Merchant: "Kos Melati", Date: "2026-12-01", CategoryID: bills.ID}
	if err := entries.Create(ctx, user, rent); err != nil {
		t.Fatal(err)
	}
	if err := repeats.Save(ctx, user, domain.Repeat{ID: uuid(2), Type: domain.Expense, Amount: 2_100_000, Merchant: "Kos Melati", CategoryID: bills.ID, Every: "month", Starts: "2026-12-01"}, "2026-12-31"); err != nil {
		t.Fatal(err)
	}
	if !named(t, pool, user)["Bills"].InUse {
		t.Error("Bills has an entry, but is not in use")
	}

	for name, try := range map[string]struct {
		err  error
		want error
	}{
		"delete one in use":         {service.Delete(ctx, user, bills.ID), category.ErrInUse},
		"a stranger's delete":       {service.Delete(ctx, stranger, other.ID), category.ErrNotFound},
		"a stranger's merge":        {service.Merge(ctx, stranger, bills.ID, other.ID), category.ErrNotFound},
		"merge into a stranger's":   {service.Merge(ctx, user, bills.ID, theirs["Other"].ID), category.ErrNotFound},
		"a stranger's change":       {service.Save(ctx, stranger, domain.Category{ID: bills.ID, Name: "Mine", Type: domain.Expense, Emoji: "🙂"}), category.ErrNotFound},
		"merge into itself":         {service.Merge(ctx, user, bills.ID, bills.ID), category.ErrInvalid},
		"merge spending and income": {service.Merge(ctx, user, bills.ID, old["Salary"].ID), category.ErrInvalid},
	} {
		if !errors.Is(try.err, try.want) {
			t.Errorf("%s: %v, want %v", name, try.err, try.want)
		}
	}

	if err := service.Merge(ctx, user, bills.ID, other.ID); err != nil {
		t.Fatal(err)
	}
	if _, there := named(t, pool, user)["Bills"]; there {
		t.Error("the merged category is still there")
	}
	stats, err := entries.Stats(ctx, user, "2026-12-01", "2026-12-31")
	if err != nil || len(stats.Categories) != 1 || stats.Categories[0].CategoryID != other.ID || stats.Categories[0].Amount != 2_100_000 {
		t.Errorf("stats = %+v, %v", stats.Categories, err)
	}
	up, err := repeats.Upcoming(ctx, user, "2026-12-31")
	if err != nil || up.Repeats[0].CategoryID != other.ID {
		t.Errorf("the repeat has %+v, %v", up.Repeats, err)
	}
	places, err := entries.Places(ctx, user)
	if err != nil || len(places) != 1 || places[0].CategoryID != other.ID {
		t.Errorf("places = %+v, %v", places, err)
	}

	if err := service.Delete(ctx, user, old["Shopping"].ID); err != nil {
		t.Errorf("delete an unused one: %v", err)
	}
	if err := service.Delete(ctx, user, old["Other income"].ID); err != nil {
		t.Error(err)
	}
	if err := service.Delete(ctx, user, old["Salary"].ID); !errors.Is(err, category.ErrInvalid) {
		t.Errorf("delete the last income category: %v", err)
	}
}
