package auth

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

const uniqueViolation = "23505"

const insertDefaultCategories = `
INSERT INTO categories (user_id, name, type, emoji, colour)
SELECT $1, name, type, emoji, colour
FROM (VALUES
    ('Food & drink', 'expense', '🍜', '#141415'),
    ('Transport', 'expense', '🛵', '#55555A'),
    ('Shopping', 'expense', '🛍️', '#8A8A8F'),
    ('Bills', 'expense', '🧾', '#B4B4B8'),
    ('Other', 'expense', '📦', '#D6D6D9'),
    ('Salary', 'income', '💼', '#3B82D6'),
    ('Other income', 'income', '💰', '#2268B8')
) AS defaults (name, type, emoji, colour)`

// Repository is the Postgres Store.
type Repository struct{ pool *pgxpool.Pool }

// NewRepository returns a Repository on top of pool.
func NewRepository(pool *pgxpool.Pool) *Repository { return &Repository{pool: pool} }

// CreateUser implements Store.
func (r *Repository) CreateUser(ctx context.Context, email, passwordHash string) (User, error) {
	user := User{Email: email}
	err := pgx.BeginFunc(ctx, r.pool, func(tx pgx.Tx) error {
		err := tx.QueryRow(ctx, `
			INSERT INTO users (id, email, password_hash) VALUES (gen_random_uuid(), $1, $2)
			RETURNING id::text`, email, passwordHash).Scan(&user.ID)
		if err != nil {
			return err
		}
		_, err = tx.Exec(ctx, insertDefaultCategories, user.ID)
		return err
	})
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) && pgErr.Code == uniqueViolation {
		return User{}, ErrEmailTaken
	}
	if err != nil {
		return User{}, fmt.Errorf("create user: %w", err)
	}
	return user, nil
}

// UserByEmail implements Store.
func (r *Repository) UserByEmail(ctx context.Context, email string) (User, string, error) {
	user := User{Email: email}
	var hash string
	err := r.pool.QueryRow(ctx, `SELECT id::text, password_hash FROM users WHERE email = $1`, email).Scan(&user.ID, &hash)
	if errors.Is(err, pgx.ErrNoRows) {
		return User{}, "", ErrCredentials
	}
	if err != nil {
		return User{}, "", fmt.Errorf("find user: %w", err)
	}
	return user, hash, nil
}

// SetPassword implements Store.
func (r *Repository) SetPassword(ctx context.Context, email, passwordHash string) error {
	return pgx.BeginFunc(ctx, r.pool, func(tx pgx.Tx) error {
		var id string
		err := tx.QueryRow(ctx, `UPDATE users SET password_hash = $2 WHERE email = $1 RETURNING id::text`, email, passwordHash).Scan(&id)
		if errors.Is(err, pgx.ErrNoRows) {
			return ErrCredentials
		}
		if err != nil {
			return fmt.Errorf("set password: %w", err)
		}
		if _, err := tx.Exec(ctx, `DELETE FROM sessions WHERE user_id = $1`, id); err != nil {
			return fmt.Errorf("end sessions: %w", err)
		}
		return nil
	})
}

// CreateSession implements Store. It also clears the user's expired sessions.
func (r *Repository) CreateSession(ctx context.Context, tokenHash []byte, userID string, expires time.Time) error {
	_, err := r.pool.Exec(ctx, `
		WITH expired AS (DELETE FROM sessions WHERE user_id = $2 AND expires_at < now())
		INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)`, tokenHash, userID, expires)
	if err != nil {
		return fmt.Errorf("create session: %w", err)
	}
	return nil
}

// UserBySession implements Store.
func (r *Repository) UserBySession(ctx context.Context, tokenHash []byte, now time.Time) (User, error) {
	var user User
	err := r.pool.QueryRow(ctx, `
		SELECT u.id::text, u.email FROM sessions s JOIN users u ON u.id = s.user_id
		WHERE s.token_hash = $1 AND s.expires_at > $2`, tokenHash, now).Scan(&user.ID, &user.Email)
	if errors.Is(err, pgx.ErrNoRows) {
		return User{}, ErrNoSession
	}
	if err != nil {
		return User{}, fmt.Errorf("find session: %w", err)
	}
	return user, nil
}

// DeleteSession implements Store.
func (r *Repository) DeleteSession(ctx context.Context, tokenHash []byte) error {
	if _, err := r.pool.Exec(ctx, `DELETE FROM sessions WHERE token_hash = $1`, tokenHash); err != nil {
		return fmt.Errorf("delete session: %w", err)
	}
	return nil
}
