package auth_test

import (
	"context"
	"errors"
	"testing"
	"time"

	"snapkas/api/internal/auth"
	"snapkas/api/internal/testdb"
)

const password = "a long enough password"

func TestAccounts(t *testing.T) {
	ctx := context.Background()
	pool := testdb.New(t)
	now := time.Now()
	service := auth.NewService(auth.NewRepository(pool), []string{" Me@Example.com "}, func() time.Time { return now })

	for name, tc := range map[string]struct {
		email, password string
		want            error
	}{
		"not allowed":    {"other@example.com", password, auth.ErrSignUpClosed},
		"short password": {"me@example.com", "short", auth.ErrWeakPassword},
		"both":           {"other@example.com", "short", auth.ErrWeakPassword},
	} {
		if _, _, err := service.SignUp(ctx, tc.email, tc.password); !errors.Is(err, tc.want) {
			t.Errorf("%s: %v", name, err)
		}
	}

	user, token, err := service.SignUp(ctx, "ME@example.com", password)
	if err != nil {
		t.Fatal(err)
	}
	var categories int
	if err := pool.QueryRow(ctx, "SELECT count(*) FROM categories WHERE user_id = $1", user.ID).Scan(&categories); err != nil || categories != 7 {
		t.Errorf("categories = %d, %v", categories, err)
	}
	if _, _, err := service.SignUp(ctx, "me@example.com", password); !errors.Is(err, auth.ErrSignUpClosed) {
		t.Errorf("duplicate: %v", err)
	}
	if got, err := service.UserFromSession(ctx, token); err != nil || got != user {
		t.Errorf("session: %+v, %v", got, err)
	}

	_, _, wrong := service.Login(ctx, "me@example.com", "not the password")
	_, _, unknown := service.Login(ctx, "who@example.com", password)
	if !errors.Is(wrong, auth.ErrCredentials) || !errors.Is(unknown, auth.ErrCredentials) {
		t.Errorf("wrong %v, unknown %v", wrong, unknown)
	}

	if err := service.Logout(ctx, token); err != nil {
		t.Fatal(err)
	}
	if _, err := service.UserFromSession(ctx, token); !errors.Is(err, auth.ErrNoSession) {
		t.Errorf("after logout: %v", err)
	}
	_, token, err = service.Login(ctx, "me@example.com", password)
	if err != nil {
		t.Fatal(err)
	}
	now = now.Add(auth.SessionLifetime + time.Second)
	if _, err := service.UserFromSession(ctx, token); !errors.Is(err, auth.ErrNoSession) {
		t.Errorf("expired: %v", err)
	}

	for range 50 {
		_, _, _ = service.Login(ctx, "me@example.com", "guessing wrong")
	}
	if _, _, err := service.Login(ctx, "me@example.com", password); !errors.Is(err, auth.ErrTooMany) {
		t.Errorf("after 50 failures: %v", err)
	}
	now = now.Add(time.Hour)
	if _, _, err := service.Login(ctx, "me@example.com", password); err != nil {
		t.Errorf("after the window: %v", err)
	}

	_, token, err = service.Login(ctx, "me@example.com", password)
	if err != nil {
		t.Fatal(err)
	}
	fresh, err := service.ResetPassword(ctx, "Me@example.com")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := service.UserFromSession(ctx, token); !errors.Is(err, auth.ErrNoSession) {
		t.Errorf("still signed in after a reset: %v", err)
	}
	if _, _, err := service.Login(ctx, "me@example.com", password); !errors.Is(err, auth.ErrCredentials) {
		t.Errorf("the old password after a reset: %v", err)
	}
	if _, _, err := service.Login(ctx, "me@example.com", fresh); err != nil {
		t.Errorf("the new password: %v", err)
	}
	if _, err := service.ResetPassword(ctx, "who@example.com"); !errors.Is(err, auth.ErrCredentials) {
		t.Errorf("reset of an unknown email: %v", err)
	}
}

func TestChangePassword(t *testing.T) {
	ctx := context.Background()
	now := time.Now()
	service := auth.NewService(auth.NewRepository(testdb.New(t)), []string{"me@example.com"}, func() time.Time { return now })
	user, phone, err := service.SignUp(ctx, "me@example.com", password)
	if err != nil {
		t.Fatal(err)
	}

	const next = "another long password"
	if _, err := service.ChangePassword(ctx, user, "not the password", next); !errors.Is(err, auth.ErrWrongPassword) {
		t.Errorf("without the current one: %v", err)
	}
	if _, err := service.ChangePassword(ctx, user, password, "short"); !errors.Is(err, auth.ErrWeakPassword) {
		t.Errorf("a weak one: %v", err)
	}
	if _, err := service.UserFromSession(ctx, phone); err != nil {
		t.Errorf("a refused change signed somebody out: %v", err)
	}

	here, err := service.ChangePassword(ctx, user, password, next)
	if err != nil {
		t.Fatal(err)
	}
	if got, err := service.UserFromSession(ctx, here); err != nil || got != user {
		t.Errorf("this device: %+v, %v", got, err)
	}
	if _, err := service.UserFromSession(ctx, phone); !errors.Is(err, auth.ErrNoSession) {
		t.Errorf("the other device is still signed in: %v", err)
	}
	if _, _, err := service.Login(ctx, "me@example.com", password); !errors.Is(err, auth.ErrCredentials) {
		t.Errorf("the old password: %v", err)
	}
	if _, _, err := service.Login(ctx, "me@example.com", next); err != nil {
		t.Errorf("the new password: %v", err)
	}

	// Somebody at an open page must not get more guesses than at the login.
	for range 50 {
		_, _ = service.ChangePassword(ctx, user, "guessing wrong", next)
	}
	if _, err := service.ChangePassword(ctx, user, next, password); !errors.Is(err, auth.ErrTooMany) {
		t.Errorf("after 50 wrong ones: %v", err)
	}
}
