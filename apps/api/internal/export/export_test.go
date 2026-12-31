package export_test

import (
	"context"
	"strings"
	"testing"

	"snapkas/api/internal/auth"
	"snapkas/api/internal/domain"
	"snapkas/api/internal/export"
	"snapkas/api/internal/goal"
	"snapkas/api/internal/testdb"
	"snapkas/api/internal/transaction"
)

func TestWriteIsATableASpreadsheetReads(t *testing.T) {
	var file strings.Builder
	err := export.Write(&file, []export.Row{
		{Date: "2026-12-30", Kind: "expense", Amount: 25_000, Place: `Kopi "Senja", Tebet`, Category: "Food & drink", Source: "GoPay"},
		{Date: "2026-12-31", Kind: "moved", Amount: 200_000, Place: `=HYPERLINK("http://evil.example")`, Source: "@cash"},
	})
	want := "Date,Type,Amount,Place,Category,Paid with\n" +
		"2026-12-30,Spent,25000,\"Kopi \"\"Senja\"\", Tebet\",Food & drink,GoPay\n" +
		"2026-12-31,Moved,200000,\"'=HYPERLINK(\"\"http://evil.example\"\")\",,'@cash\n"
	if err != nil || file.String() != want {
		t.Errorf("got %v\n%s\nwant\n%s", err, file.String(), want)
	}
}

func TestEverythingIsAllOfOneUser(t *testing.T) {
	ctx := context.Background()
	pool := testdb.New(t)
	entries := transaction.NewService(transaction.NewRepository(pool))
	goals := goal.NewService(goal.NewRepository(pool))
	id := func(n string) string { return "00000000-0000-4000-8000-00000000000" + n }
	var users []string
	for i, email := range []string{"a@example.com", "b@example.com"} {
		user, err := auth.NewRepository(pool).CreateUser(ctx, email, "")
		if err != nil {
			t.Fatal(err)
		}
		categories, err := entries.Categories(ctx, user.ID)
		if err != nil {
			t.Fatal(err)
		}
		t1 := domain.Transaction{ID: id(string(rune('1' + i))), Type: categories[0].Type, Amount: 5000, Merchant: email, Date: "2020-02-29", CategoryID: categories[0].ID}
		if err := entries.Create(ctx, user.ID, t1); err != nil {
			t.Fatal(err)
		}
		users = append(users, user.ID)
	}
	if err := goals.Save(ctx, users[0], domain.Goal{ID: id("7"), Name: "Trip", Target: 10_000}); err != nil {
		t.Fatal(err)
	}
	if err := goals.Deposit(ctx, users[0], id("7"), domain.Deposit{ID: id("8"), Amount: 1000, Date: "2026-12-31"}); err != nil {
		t.Fatal(err)
	}
	rows, err := export.NewRepository(pool).Everything(ctx, users[0])
	if err != nil || len(rows) != 2 {
		t.Fatalf("%+v, %v", rows, err)
	}
	if rows[0].Place != "a@example.com" || rows[0].Category == "" || rows[1] != (export.Row{Date: "2026-12-31", Kind: "goal", Amount: 1000, Place: "Trip"}) {
		t.Errorf("rows = %+v", rows)
	}
}
