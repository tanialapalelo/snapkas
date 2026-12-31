package category

import (
	"context"
	"errors"
	"fmt"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"

	"snapkas/api/internal/domain"
	"snapkas/api/internal/transaction"
)

const (
	foreignKeyViolation = "23503"
	uniqueViolation     = "23505"
)

// Repository is the Postgres Store.
type Repository struct{ pool *pgxpool.Pool }

// NewRepository returns a Repository on top of pool.
func NewRepository(pool *pgxpool.Pool) *Repository { return &Repository{pool: pool} }

// List implements Store.
func (r *Repository) List(ctx context.Context, userID string) ([]domain.Category, error) {
	return transaction.NewRepository(r.pool).Categories(ctx, userID)
}

// Save implements Store. A new one comes last.
func (r *Repository) Save(ctx context.Context, userID string, c domain.Category) error {
	tag, err := r.pool.Exec(ctx, `
		INSERT INTO categories (id, user_id, name, type, emoji, colour, month_limit, position)
		SELECT $1, $2, $3, $4, $5, '', NULLIF($6::bigint, 0),
			1 + COALESCE((SELECT max(position) FROM categories WHERE user_id = $2), 0)
		ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, emoji = EXCLUDED.emoji, month_limit = EXCLUDED.month_limit
		WHERE categories.user_id = EXCLUDED.user_id AND categories.type = EXCLUDED.type`,
		c.ID, userID, c.Name, c.Type, c.Emoji, int64(c.Limit))
	if is(err, uniqueViolation) {
		return invalid("there is a category with this name already")
	}
	if err != nil {
		return fmt.Errorf("save category %s: %w", c.ID, err)
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

// Order implements Store.
func (r *Repository) Order(ctx context.Context, userID string, ids []string) error {
	_, err := r.pool.Exec(ctx, `
		UPDATE categories c SET position = o.position
		FROM unnest($2::text[]) WITH ORDINALITY AS o (id, position)
		WHERE c.id = o.id::uuid AND c.user_id = $1`, userID, ids)
	if err != nil {
		return fmt.Errorf("order categories: %w", err)
	}
	return nil
}

// Merge implements Store.
func (r *Repository) Merge(ctx context.Context, userID, from, into string) error {
	return pgx.BeginFunc(ctx, r.pool, func(tx pgx.Tx) error {
		// Locked, so that no other tab can file a new entry under the one that goes.
		rows, err := tx.Query(ctx, `
			SELECT type FROM categories WHERE user_id = $1 AND id IN ($2, $3) ORDER BY id FOR UPDATE`, userID, from, into)
		if err != nil {
			return fmt.Errorf("lock categories: %w", err)
		}
		types, err := pgx.CollectRows(rows, pgx.RowTo[string])
		if err != nil {
			return fmt.Errorf("read categories: %w", err)
		}
		if len(types) != 2 {
			return ErrNotFound
		}
		if types[0] != types[1] {
			return invalid("spending and income cannot be merged")
		}
		for _, table := range []string{"transactions", "repeats", "places"} {
			if _, err := tx.Exec(ctx, `UPDATE `+table+` SET category_id = $3 WHERE user_id = $1 AND category_id = $2`, userID, from, into); err != nil {
				return fmt.Errorf("move %s: %w", table, err)
			}
		}
		if _, err := tx.Exec(ctx, `DELETE FROM categories WHERE id = $2 AND user_id = $1`, userID, from); err != nil {
			return fmt.Errorf("remove the merged category: %w", err)
		}
		return nil
	})
}

// Delete implements Store. The database refuses one that an entry has.
func (r *Repository) Delete(ctx context.Context, userID, id string) error {
	tag, err := r.pool.Exec(ctx, `DELETE FROM categories WHERE id = $1 AND user_id = $2`, id, userID)
	if is(err, foreignKeyViolation) {
		return ErrInUse
	}
	if err != nil {
		return fmt.Errorf("delete category %s: %w", id, err)
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

func is(err error, code string) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == code
}
