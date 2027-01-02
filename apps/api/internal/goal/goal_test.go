package goal_test

import (
	"context"
	"errors"
	"fmt"
	"testing"

	"snapkas/api/internal/auth"
	"snapkas/api/internal/domain"
	"snapkas/api/internal/goal"
	"snapkas/api/internal/testdb"
)

const (
	trip    = "11111111-1111-4111-8111-111111111111"
	deposit = "22222222-2222-4222-8222-222222222222"
	other   = "00000000-0000-4000-8000-000000000002"
)

func TestGoals(t *testing.T) {
	ctx := context.Background()
	pool := testdb.New(t)
	service := goal.NewService(goal.NewRepository(pool))
	user, err := auth.NewRepository(pool).CreateUser(ctx, "owner@example.com", "")
	if err != nil {
		t.Fatal(err)
	}
	g := domain.Goal{ID: trip, Name: " Trip ", Target: 15_000_000, Due: "2027-06"}
	in := domain.Deposit{ID: deposit, Amount: 500_000, Date: "2026-12-17"}

	// A resend with a corrected amount replaces the first one.
	wrong := in
	wrong.Amount = 1
	if err := service.Save(ctx, user.ID, g); err != nil {
		t.Fatal(err)
	}
	if err := service.Deposit(ctx, user.ID, trip, wrong); err != nil {
		t.Fatal(err)
	}
	// Saving and depositing twice must count once.
	for range 2 {
		if err := service.Save(ctx, user.ID, g); err != nil {
			t.Fatal(err)
		}
		if err := service.Deposit(ctx, user.ID, trip, in); err != nil {
			t.Fatal(err)
		}
	}
	list, err := service.List(ctx, user.ID)
	if err != nil || len(list) != 1 || list[0].Name != "Trip" || list[0].Saved != 500_000 || list[0].Due != "2027-06" ||
		len(list[0].Months) != 1 || list[0].Months[0] != (domain.MonthSave{Month: "2026-12", Amount: 500_000}) {
		t.Fatalf("list = %+v, %v", list, err)
	}

	// Nobody else can see, change, fill or delete it.
	theirs, err := service.List(ctx, other)
	if err != nil || len(theirs) != 0 {
		t.Errorf("another user sees %+v, %v", theirs, err)
	}
	for name, err := range map[string]error{
		"save":    service.Save(ctx, other, g),
		"deposit": service.Deposit(ctx, other, trip, domain.Deposit{ID: "33333333-3333-4333-8333-333333333333", Amount: 1, Date: "2026-12-17"}),
		"undo":    service.Undo(ctx, other, trip, deposit),
		"delete":  service.Delete(ctx, other, trip),
	} {
		if !errors.Is(err, goal.ErrNotFound) {
			t.Errorf("%s by another user: %v", name, err)
		}
	}

	if err := service.Undo(ctx, user.ID, trip, deposit); err != nil {
		t.Errorf("undo: %v", err)
	}
	for i := range goal.MaxGoals - 1 {
		g.ID = fmt.Sprintf("00000000-0000-4000-9000-%012d", i)
		if err := service.Save(ctx, user.ID, g); err != nil {
			t.Fatal(err)
		}
	}
	g.ID = "44444444-4444-4444-8444-444444444444"
	if err := service.Save(ctx, user.ID, g); !errors.Is(err, goal.ErrInvalid) {
		t.Errorf("goal past the limit: %v", err)
	}
	g.ID = trip
	if err := service.Save(ctx, user.ID, g); err != nil {
		t.Errorf("rewrite at the limit: %v", err)
	}
	if err := service.Delete(ctx, user.ID, trip); err != nil {
		t.Errorf("delete: %v", err)
	}
}

func TestSaveRejects(t *testing.T) {
	service := goal.NewService(nil)
	valid := domain.Goal{ID: trip, Name: "Trip", Target: 1}
	for name, change := range map[string]func(*domain.Goal){
		"no name":     func(g *domain.Goal) { g.Name = " " },
		"zero target": func(g *domain.Goal) { g.Target = 0 },
		"bad due":     func(g *domain.Goal) { g.Due = "June" },
		"bad id":      func(g *domain.Goal) { g.ID = "1" },
	} {
		g := valid
		change(&g)
		if err := service.Save(context.Background(), other, g); !errors.Is(err, goal.ErrInvalid) {
			t.Errorf("%s: %v", name, err)
		}
	}
}

func TestAYearThatIsASlipIsRefused(t *testing.T) {
	ctx := context.Background()
	service := goal.NewService(nil) // nothing may reach the store
	for _, due := range []string{"0000-05", "0206-06", "9999-01"} {
		if err := service.Save(ctx, other, domain.Goal{ID: trip, Name: "Trip", Target: 1, Due: due}); !errors.Is(err, goal.ErrInvalid) {
			t.Errorf("due %s: %v", due, err)
		}
		if err := service.Deposit(ctx, other, trip, domain.Deposit{ID: deposit, Amount: 1, Date: due + "-01"}); !errors.Is(err, goal.ErrInvalid) {
			t.Errorf("deposit %s: %v", due, err)
		}
	}
}
