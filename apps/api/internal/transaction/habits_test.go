package transaction_test

import (
	"context"
	"testing"
	"time"

	"snapkas/api/internal/domain"
	"snapkas/api/internal/testdb"
)

func TestTheLastCategoryOfAPlaceIsRemembered(t *testing.T) {
	ctx := context.Background()
	service, repo, owner, food := account(t)
	var shopping string
	categories, err := repo.Categories(ctx, owner)
	if err != nil {
		t.Fatal(err)
	}
	for _, c := range categories {
		if c.Name == "Shopping" {
			shopping = c.ID
		}
	}
	today := time.Now().Format(time.DateOnly)
	first, second, other := sample(uuid(1), food, today), sample(uuid(2), food, today), sample(uuid(3), food, today)
	first.Merchant, second.Merchant, other.Merchant = "Kopi Senja", " kopi  SENJA", "Roti"
	second.CategoryID, second.Amount, other.Source = shopping, 30000, "GoPay"
	for _, tx := range []domain.Transaction{first, second, other} {
		if err := service.Create(ctx, owner, tx); err != nil {
			t.Fatal(err)
		}
	}
	chosen := func() string {
		t.Helper()
		places, err := service.Places(ctx, owner)
		if err != nil || len(places) != 2 {
			t.Fatalf("places = %+v, %v", places, err)
		}
		if places[0].Key == "kopi senja" {
			return places[0].CategoryID
		}
		return places[1].CategoryID
	}
	if chosen() != shopping {
		t.Error("the last choice must win")
	}
	// Changing an old entry is a choice too.
	if err := service.Update(ctx, owner, first); err != nil {
		t.Fatal(err)
	}
	if chosen() != food {
		t.Error("an edit must be remembered")
	}

	third := first
	third.ID = uuid(4)
	if err := service.Create(ctx, owner, third); err != nil {
		t.Fatal(err)
	}
	habits, err := service.Habits(ctx, owner)
	if err != nil || len(habits.Often) != 1 || habits.Often[0].Amount != 25000 || habits.Often[0].CategoryID != food {
		t.Errorf("habits = %+v, %v", habits, err)
	}
	if len(habits.Sources) != 1 || habits.Sources[0] != "GoPay" {
		t.Errorf("sources = %v", habits.Sources)
	}
	theirs, err := service.Habits(ctx, otherUser)
	if err != nil || len(theirs.Places)+len(theirs.Often)+len(theirs.Sources) != 0 {
		t.Errorf("another account sees %+v, %v", theirs, err)
	}
}

func TestOldEntriesAreRememberedByTheMigration(t *testing.T) {
	ctx := context.Background()
	const beforePlaces = 20261231120000
	pool := testdb.New(t)
	migrator := testdb.Migrator(t, pool)
	if _, err := migrator.DownTo(ctx, beforePlaces); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
		WITH owner AS (INSERT INTO users (id, email) VALUES ('00000000-0000-4000-8000-0000000000aa', 'old@example.com') RETURNING id),
		kinds AS (INSERT INTO categories (id, user_id, name, type, emoji, colour)
			SELECT x.id::uuid, owner.id, x.name, 'expense', '', '' FROM owner, (VALUES ('00000000-0000-4000-8000-0000000000c1', 'Food'), ('00000000-0000-4000-8000-0000000000c2', 'Fun')) AS x (id, name) RETURNING id, user_id)
		SELECT count(*) FROM kinds`); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, `
		INSERT INTO transactions (id, user_id, type, amount, merchant, date, category_id) VALUES
			(gen_random_uuid(), '00000000-0000-4000-8000-0000000000aa', 'expense', 1, 'KOPI, Senja!', '2026-12-01', '00000000-0000-4000-8000-0000000000c1'),
			(gen_random_uuid(), '00000000-0000-4000-8000-0000000000aa', 'expense', 1, 'Kopi Senja', '2026-12-02', '00000000-0000-4000-8000-0000000000c2')`); err != nil {
		t.Fatal(err)
	}
	if _, err := migrator.Up(ctx); err != nil {
		t.Fatal(err)
	}
	var key, category string
	if err := pool.QueryRow(ctx, `SELECT key, category_id::text FROM places`).Scan(&key, &category); err != nil || key != "kopi senja" || category != "00000000-0000-4000-8000-0000000000c2" {
		t.Errorf("remembered %q as %s, %v", key, category, err)
	}
}
