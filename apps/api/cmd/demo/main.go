// Command demo fills an empty demo database with an account and three invented
// months. `make demo` runs it.
package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"log"
	"net/url"
	"os"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"snapkas/api/internal/auth"
	"snapkas/api/internal/demo"
	"snapkas/api/internal/domain"
	"snapkas/api/internal/goal"
	"snapkas/api/internal/repeat"
	"snapkas/api/internal/transaction"
	"snapkas/api/migrations"
)

func main() {
	quiet := flag.Int("quiet", 0, "leave the last `days` empty, as if nothing was recorded")
	flag.Parse()
	if err := run(context.Background(), os.Getenv("DATABASE_URL"), time.Now(), *quiet); err != nil {
		log.Fatal(err)
	}
	fmt.Printf("Demo account: %s, password: %s\n", demo.Email, demo.Password)
}

func run(ctx context.Context, address string, now time.Time, quiet int) error {
	target, err := url.Parse(address)
	if err != nil {
		return errors.New("DATABASE_URL is not a valid address")
	}
	// The password of this account is public, so it must never reach real data.
	if !strings.HasSuffix(target.Path, "_demo") {
		return errors.New("the demo only fills a database whose name ends in _demo")
	}
	pool, err := pgxpool.New(ctx, address)
	if err != nil {
		return err
	}
	defer pool.Close()
	if err := migrations.Up(ctx, pool); err != nil {
		return err
	}
	user, _, err := auth.NewService(auth.NewRepository(pool), []string{demo.Email}, time.Now).SignUp(ctx, demo.Email, demo.Password)
	if err != nil {
		return fmt.Errorf("make the demo account: %w", err)
	}

	entries := transaction.NewService(transaction.NewRepository(pool))
	categories, err := entries.Categories(ctx, user.ID)
	if err != nil {
		return err
	}
	idOf := map[string]string{}
	for _, c := range categories {
		idOf[c.Name] = c.ID
	}
	for _, e := range demo.Entries(now, quiet) {
		t := domain.Transaction{ID: e.ID, Type: e.Type, Amount: e.Amount, Merchant: e.Merchant, Date: e.Date, CategoryID: idOf[e.Category], Source: e.Source}
		if err := entries.Create(ctx, user.ID, t); err != nil {
			return fmt.Errorf("save %s: %w", e.Merchant, err)
		}
	}

	goals := goal.NewService(goal.NewRepository(pool))
	trip, deposits := demo.Trip(now)
	if err := goals.Save(ctx, user.ID, trip); err != nil {
		return err
	}
	for _, d := range deposits {
		if err := goals.Deposit(ctx, user.ID, trip.ID, d); err != nil {
			return err
		}
	}
	repeats := repeat.NewService(repeat.NewRepository(pool))
	for _, r := range demo.Repeats(now) {
		r.CategoryID = idOf[r.CategoryID]
		if err := repeats.Save(ctx, user.ID, r, now.Format(time.DateOnly)); err != nil {
			return fmt.Errorf("repeat %s: %w", r.Merchant, err)
		}
	}
	return nil
}
