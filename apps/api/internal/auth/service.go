// Package auth holds accounts and sessions.
package auth

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"errors"
	"slices"
	"strings"
	"time"
	"unicode/utf8"
)

// SessionLifetime is how long a sign-in lasts.
const SessionLifetime = 30 * 24 * time.Hour

const (
	minPasswordLength = 10
	maxPasswordLength = 128
	maxEmailLength    = 254
)

// Errors a caller can act on.
var (
	ErrSignUpClosed = errors.New("this email cannot sign up")
	ErrWeakPassword = errors.New("the password needs 10 to 128 characters")
	ErrCredentials  = errors.New("wrong email or password")
	// ErrWrongPassword is for somebody who is signed in, so it is no 401.
	ErrWrongPassword = errors.New("that is not your current password")
	ErrTooMany       = errors.New("too many attempts, wait a few minutes")
	ErrNoSession     = errors.New("not signed in")
	ErrEmailTaken    = errors.New("email already registered")
)

// User is a signed-in account.
type User struct {
	ID    string `json:"id"`
	Email string `json:"email"`
}

// Store persists accounts and sessions.
type Store interface {
	// CreateUser makes the user and their default categories, or neither.
	CreateUser(ctx context.Context, email, passwordHash string) (User, error)
	UserByEmail(ctx context.Context, email string) (User, string, error)
	CreateSession(ctx context.Context, tokenHash []byte, userID string, expires time.Time) error
	UserBySession(ctx context.Context, tokenHash []byte, now time.Time) (User, error)
	DeleteSession(ctx context.Context, tokenHash []byte) error
	// SetPassword also ends every session of the user. ErrCredentials means
	// there is no such email.
	SetPassword(ctx context.Context, email, passwordHash string) error
}

// Service applies the account rules.
type Service struct {
	store   Store
	allowed []string
	now     func() time.Time
	logins  throttle
	signups throttle
}

// NewService lets only the allowed emails sign up. now is the clock.
func NewService(store Store, allowed []string, now func() time.Time) *Service {
	lower := make([]string, len(allowed))
	for i, email := range allowed {
		lower[i] = normalise(email)
	}
	return &Service{store: store, allowed: lower, now: now}
}

func normalise(email string) string { return strings.ToLower(strings.TrimSpace(email)) }

func goodPassword(password string) bool {
	n := utf8.RuneCountInString(password)
	return n >= minPasswordLength && n <= maxPasswordLength
}

// SignUp creates an account and signs it in. It returns the session token.
func (s *Service) SignUp(ctx context.Context, email, password string) (User, string, error) {
	email = normalise(email)
	// Before the email, so a weak password does not reveal which are allowed.
	if !goodPassword(password) {
		return User{}, "", ErrWeakPassword
	}
	if len(email) > maxEmailLength || !slices.Contains(s.allowed, email) {
		return User{}, "", ErrSignUpClosed
	}
	// Only allowed emails get this far, so this bounds the hashing they cost.
	if !s.signups.allow(email, s.now()) {
		return User{}, "", ErrTooMany
	}
	user, err := s.store.CreateUser(ctx, email, hashPassword(password))
	if errors.Is(err, ErrEmailTaken) {
		return User{}, "", ErrSignUpClosed
	}
	if err != nil {
		return User{}, "", err
	}
	token, err := s.startSession(ctx, user.ID)
	return user, token, err
}

// Login checks the password and returns a new session token.
func (s *Service) Login(ctx context.Context, email, password string) (User, string, error) {
	user, err := s.check(ctx, normalise(email), password)
	if err != nil {
		return User{}, "", err
	}
	token, err := s.startSession(ctx, user.ID)
	return user, token, err
}

// check returns the account that email and password open.
func (s *Service) check(ctx context.Context, email, password string) (User, error) {
	if len(email) > maxEmailLength || len(password) > maxPasswordLength*utf8.UTFMax {
		return User{}, ErrCredentials
	}
	if !s.logins.allow(email, s.now()) {
		return User{}, ErrTooMany
	}
	user, hash, err := s.store.UserByEmail(ctx, email)
	if errors.Is(err, ErrCredentials) {
		passwordMatches(password, decoy)
		return User{}, ErrCredentials
	}
	if err != nil {
		return User{}, err
	}
	if !passwordMatches(password, hash) {
		return User{}, ErrCredentials
	}
	s.logins.succeeded(email)
	return user, nil
}

// ChangePassword replaces the password of user, who has to know the current one.
// Every device is signed out; the token it returns keeps this one signed in.
func (s *Service) ChangePassword(ctx context.Context, user User, current, next string) (string, error) {
	if !goodPassword(next) {
		return "", ErrWeakPassword
	}
	// A wrong current password counts as a failed login, so an open page is no
	// way around that limit.
	if _, err := s.check(ctx, user.Email, current); err != nil {
		if errors.Is(err, ErrCredentials) {
			return "", ErrWrongPassword
		}
		return "", err
	}
	if err := s.store.SetPassword(ctx, user.Email, hashPassword(next)); err != nil {
		return "", err
	}
	return s.startSession(ctx, user.ID)
}

// ResetPassword gives the account a new random password and returns it. Every
// device is signed out.
func (s *Service) ResetPassword(ctx context.Context, email string) (string, error) {
	password := rand.Text()
	return password, s.store.SetPassword(ctx, normalise(email), hashPassword(password))
}

// Logout ends the session of token.
func (s *Service) Logout(ctx context.Context, token string) error {
	return s.store.DeleteSession(ctx, digest(token))
}

// UserFromSession returns who token belongs to, or ErrNoSession.
func (s *Service) UserFromSession(ctx context.Context, token string) (User, error) {
	if token == "" {
		return User{}, ErrNoSession
	}
	return s.store.UserBySession(ctx, digest(token), s.now())
}

// digest is what gets stored, so a leaked database holds no usable token.
func digest(token string) []byte {
	sum := sha256.Sum256([]byte(token))
	return sum[:]
}

func (s *Service) startSession(ctx context.Context, userID string) (string, error) {
	token := rand.Text()
	return token, s.store.CreateSession(ctx, digest(token), userID, s.now().Add(SessionLifetime))
}
