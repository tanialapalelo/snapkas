package export

import (
	"context"
	"fmt"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Repository reads everything of one user from Postgres.
type Repository struct{ pool *pgxpool.Pool }

// NewRepository returns a Repository on top of pool.
func NewRepository(pool *pgxpool.Pool) *Repository { return &Repository{pool: pool} }

// Everything returns all entries and goal deposits, the oldest first.
func (r *Repository) Everything(ctx context.Context, userID string) ([]Row, error) {
	rows, err := r.pool.Query(ctx, `
		SELECT date::text, kind, amount, place, category, source FROM (
			SELECT t.date, t.created_at, t.id, t.type::text AS kind, t.amount, t.merchant AS place, COALESCE(c.name, '') AS category, t.source
			FROM transactions t LEFT JOIN categories c ON c.id = t.category_id
			WHERE t.user_id = $1
			UNION ALL
			SELECT d.date, d.created_at, d.id, 'goal', d.amount, g.name, '', ''
			FROM goal_deposits d JOIN goals g ON g.id = d.goal_id
			WHERE g.user_id = $1
		) AS everything ORDER BY date, created_at, id`, userID)
	if err != nil {
		return nil, fmt.Errorf("query everything: %w", err)
	}
	list, err := pgx.CollectRows(rows, pgx.RowToStructByPos[Row])
	if err != nil {
		return nil, fmt.Errorf("read everything: %w", err)
	}
	return list, nil
}
