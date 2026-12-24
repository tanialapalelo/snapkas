package transaction

import (
	"context"
	"errors"
	"fmt"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"

	"snapkas/api/internal/domain"
)

const (
	listLimit           = 100
	foreignKeyViolation = "23503"
)

// Repository is the Postgres Store.
type Repository struct{ pool *pgxpool.Pool }

// NewRepository returns a Repository on top of pool.
func NewRepository(pool *pgxpool.Pool) *Repository { return &Repository{pool: pool} }

// Create inserts t. A repeated ID is ignored, so a retry never duplicates.
func (r *Repository) Create(ctx context.Context, userID string, t domain.Transaction) error {
	_, err := r.pool.Exec(ctx, `
		INSERT INTO transactions (id, user_id, type, amount, merchant, date, category_id, source)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
		ON CONFLICT (id) DO NOTHING`,
		t.ID, userID, t.Type, t.Amount, t.Merchant, t.Date, t.CategoryID, t.Source)
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) && pgErr.Code == foreignKeyViolation {
		return fmt.Errorf("%w: unknown category for this type", ErrInvalid)
	}
	if err != nil {
		return fmt.Errorf("insert transaction %s: %w", t.ID, err)
	}
	return nil
}

// List returns up to listLimit transactions of the user, newest first.
func (r *Repository) List(ctx context.Context, userID string) ([]domain.Transaction, error) {
	rows, err := r.pool.Query(ctx, `
		SELECT id::text, type, amount, merchant, date::text, category_id::text, source
		FROM transactions
		WHERE user_id = $1
		ORDER BY date DESC, created_at DESC
		LIMIT $2`, userID, listLimit)
	if err != nil {
		return nil, fmt.Errorf("query transactions: %w", err)
	}
	list, err := pgx.CollectRows(rows, pgx.RowToStructByPos[domain.Transaction])
	if err != nil {
		return nil, fmt.Errorf("read transactions: %w", err)
	}
	return list, nil
}

// Categories returns the user's categories, in a stable order.
func (r *Repository) Categories(ctx context.Context, userID string) ([]domain.Category, error) {
	rows, err := r.pool.Query(ctx, `
		SELECT id::text, name, type, emoji FROM categories
		WHERE user_id = $1 ORDER BY type, name`, userID)
	if err != nil {
		return nil, fmt.Errorf("query categories: %w", err)
	}
	list, err := pgx.CollectRows(rows, pgx.RowToStructByPos[domain.Category])
	if err != nil {
		return nil, fmt.Errorf("read categories: %w", err)
	}
	return list, nil
}
