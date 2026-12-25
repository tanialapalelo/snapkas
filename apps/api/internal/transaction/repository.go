package transaction

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"

	"snapkas/api/internal/domain"
)

const (
	// PageSize is how many transactions one page holds.
	PageSize            = 50
	foreignKeyViolation = "23503"
)

// Repository is the Postgres Store.
type Repository struct{ pool *pgxpool.Pool }

// NewRepository returns a Repository on top of pool.
func NewRepository(pool *pgxpool.Pool) *Repository { return &Repository{pool: pool} }

// Create inserts t. A repeated ID is ignored, so a retry never duplicates.
func (r *Repository) Create(ctx context.Context, userID string, t domain.Transaction) error {
	// A repeat of the same id is a retry, possibly after the user corrected
	// something, so the latest values win. Another user's row is left alone.
	tag, err := r.pool.Exec(ctx, `
		INSERT INTO transactions (id, user_id, type, amount, merchant, date, category_id, source)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
		ON CONFLICT (id) DO UPDATE SET
			type = EXCLUDED.type, amount = EXCLUDED.amount, merchant = EXCLUDED.merchant,
			date = EXCLUDED.date, category_id = EXCLUDED.category_id, source = EXCLUDED.source
		WHERE transactions.user_id = EXCLUDED.user_id`,
		t.ID, userID, t.Type, t.Amount, t.Merchant, t.Date, t.CategoryID, t.Source)
	if isUnknownCategory(err) {
		return fmt.Errorf("%w: unknown category for this type", ErrInvalid)
	}
	if err != nil {
		return fmt.Errorf("insert transaction %s: %w", t.ID, err)
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

// List returns a page of the month starting at from, newest first.
func (r *Repository) List(ctx context.Context, userID string, from time.Time, page int) (domain.Page, error) {
	// One row beyond the page says whether there is another.
	rows, err := r.pool.Query(ctx, `
		SELECT id::text, type, amount, merchant, date::text, category_id::text, source
		FROM transactions
		WHERE user_id = $1 AND date >= $2 AND date < $3
		ORDER BY date DESC, created_at DESC, id
		LIMIT $4 OFFSET $5`, userID, from, from.AddDate(0, 1, 0), PageSize+1, (page-1)*PageSize)
	if err != nil {
		return domain.Page{}, fmt.Errorf("query transactions: %w", err)
	}
	list, err := pgx.CollectRows(rows, pgx.RowToStructByPos[domain.Transaction])
	if err != nil {
		return domain.Page{}, fmt.Errorf("read transactions: %w", err)
	}
	more := len(list) > PageSize
	if more {
		list = list[:PageSize]
	}
	totals, err := r.dayTotals(ctx, userID, from)
	if err != nil {
		return domain.Page{}, err
	}
	return domain.Page{Transactions: list, HasMore: more, DayTotals: totals}, nil
}

// dayTotals is income minus expenses for each date of the month.
func (r *Repository) dayTotals(ctx context.Context, userID string, from time.Time) (map[string]domain.Rupiah, error) {
	rows, err := r.pool.Query(ctx, `
		SELECT date::text, SUM(CASE WHEN type = 'income' THEN amount ELSE -amount END)::bigint
		FROM transactions
		WHERE user_id = $1 AND date >= $2 AND date < $3
		GROUP BY date`, userID, from, from.AddDate(0, 1, 0))
	if err != nil {
		return nil, fmt.Errorf("query day totals: %w", err)
	}
	totals := map[string]domain.Rupiah{}
	var date string
	var total domain.Rupiah
	if _, err := pgx.ForEachRow(rows, []any{&date, &total}, func() error {
		totals[date] = total
		return nil
	}); err != nil {
		return nil, fmt.Errorf("read day totals: %w", err)
	}
	return totals, nil
}

// Month returns everything the user recorded in the month starting at from.
// One person's month is small; the summary needs all of it.
func (r *Repository) Month(ctx context.Context, userID string, from time.Time) ([]domain.Transaction, error) {
	rows, err := r.pool.Query(ctx, `
		SELECT id::text, type, amount, merchant, date::text, category_id::text, source
		FROM transactions
		WHERE user_id = $1 AND date >= $2 AND date < $3`, userID, from, from.AddDate(0, 1, 0))
	if err != nil {
		return nil, fmt.Errorf("query month: %w", err)
	}
	list, err := pgx.CollectRows(rows, pgx.RowToStructByPos[domain.Transaction])
	if err != nil {
		return nil, fmt.Errorf("read month: %w", err)
	}
	return list, nil
}

// Update rewrites the row with t.ID, only if it is the user's.
func (r *Repository) Update(ctx context.Context, userID string, t domain.Transaction) error {
	tag, err := r.pool.Exec(ctx, `
		UPDATE transactions
		SET type = $3, amount = $4, merchant = $5, date = $6, category_id = $7, source = $8
		WHERE id = $1 AND user_id = $2`,
		t.ID, userID, t.Type, t.Amount, t.Merchant, t.Date, t.CategoryID, t.Source)
	if isUnknownCategory(err) {
		return fmt.Errorf("%w: unknown category for this type", ErrInvalid)
	}
	if err != nil {
		return fmt.Errorf("update transaction %s: %w", t.ID, err)
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

// Delete removes the row, only if it is the user's.
func (r *Repository) Delete(ctx context.Context, userID, id string) error {
	tag, err := r.pool.Exec(ctx, `DELETE FROM transactions WHERE id = $1 AND user_id = $2`, id, userID)
	if err != nil {
		return fmt.Errorf("delete transaction %s: %w", id, err)
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

func isUnknownCategory(err error) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == foreignKeyViolation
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
