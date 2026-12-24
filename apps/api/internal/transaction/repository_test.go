package transaction_test

import (
	"context"
	"errors"
	"testing"

	"snapkas/api/internal/auth"
	"snapkas/api/internal/domain"
	"snapkas/api/internal/testdb"
	"snapkas/api/internal/transaction"
)

const (
	otherUser = "00000000-0000-4000-8000-000000000002"
)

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

	got, err := repo.List(ctx, devUser)
	if err != nil {
		t.Fatal(err)
	}
	if len(got) != 2 || got[0] != newer || got[1] != older {
		t.Errorf("list = %+v, want the two rows once each, newest first", got)
	}

	others, err := repo.List(ctx, otherUser)
	if err != nil {
		t.Fatal(err)
	}
	if len(others) != 0 {
		t.Errorf("another user sees %+v", others)
	}

	wrong := sample("33333333-3333-4333-8333-333333333333", categoryOf(t, repo, devUser, domain.Income), "2026-12-03")
	if err := repo.Create(ctx, devUser, wrong); !errors.Is(err, transaction.ErrInvalid) {
		t.Errorf("income category on an expense: err = %v, want ErrInvalid", err)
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
