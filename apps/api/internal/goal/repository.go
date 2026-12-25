package goal

import (
	"context"
	"fmt"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"snapkas/api/internal/domain"
)

// Repository is the Postgres Store.
type Repository struct{ pool *pgxpool.Pool }

// NewRepository returns a Repository on top of pool.
func NewRepository(pool *pgxpool.Pool) *Repository { return &Repository{pool: pool} }

// List returns the user's goals with what was saved, month by month.
func (r *Repository) List(ctx context.Context, userID string) ([]domain.Goal, error) {
	rows, err := r.pool.Query(ctx, `
		SELECT id::text, name, target, COALESCE(to_char(due, 'YYYY-MM'), '')
		FROM goals WHERE user_id = $1
		ORDER BY due NULLS LAST, created_at, id`, userID)
	if err != nil {
		return nil, fmt.Errorf("query goals: %w", err)
	}
	goals, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (domain.Goal, error) {
		g := domain.Goal{Months: []domain.MonthSave{}}
		err := row.Scan(&g.ID, &g.Name, &g.Target, &g.Due)
		return g, err
	})
	if err != nil {
		return nil, fmt.Errorf("read goals: %w", err)
	}

	at := make(map[string]int, len(goals))
	for i, g := range goals {
		at[g.ID] = i
	}
	rows, err = r.pool.Query(ctx, `
		SELECT d.goal_id::text, to_char(d.date, 'YYYY-MM') AS month, SUM(d.amount)::bigint
		FROM goal_deposits d JOIN goals g ON g.id = d.goal_id
		WHERE g.user_id = $1
		GROUP BY d.goal_id, month ORDER BY month`, userID)
	if err != nil {
		return nil, fmt.Errorf("query deposits: %w", err)
	}
	var id string
	var save domain.MonthSave
	if _, err := pgx.ForEachRow(rows, []any{&id, &save.Month, &save.Amount}, func() error {
		// A goal made between the two reads is not in the list yet.
		if i, ok := at[id]; ok {
			goals[i].Months = append(goals[i].Months, save)
			goals[i].Saved += save.Amount
		}
		return nil
	}); err != nil {
		return nil, fmt.Errorf("read deposits: %w", err)
	}
	return goals, nil
}

// Save inserts g, or rewrites it if it is already the user's.
func (r *Repository) Save(ctx context.Context, userID string, g domain.Goal) error {
	// A new goal is refused past the limit; rewriting one is always allowed.
	tag, err := r.pool.Exec(ctx, `
		INSERT INTO goals (id, user_id, name, target, due)
		SELECT $1, $2, $3, $4, to_date(NULLIF($5, ''), 'YYYY-MM')
		WHERE EXISTS (SELECT 1 FROM goals WHERE id = $1)
			OR (SELECT count(*) FROM goals WHERE user_id = $2) < $6
		ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, target = EXCLUDED.target, due = EXCLUDED.due
		WHERE goals.user_id = EXCLUDED.user_id`,
		g.ID, userID, g.Name, g.Target, g.Due, MaxGoals)
	if err != nil {
		return fmt.Errorf("save goal %s: %w", g.ID, err)
	}
	if tag.RowsAffected() == 0 {
		var exists bool
		if err := r.pool.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM goals WHERE id = $1)`, g.ID).Scan(&exists); err != nil {
			return fmt.Errorf("check goal %s: %w", g.ID, err)
		}
		if exists {
			return ErrNotFound
		}
		return invalid(fmt.Sprintf("at most %d goals", MaxGoals))
	}
	return nil
}

// Delete removes the goal, only if it is the user's.
func (r *Repository) Delete(ctx context.Context, userID, id string) error {
	tag, err := r.pool.Exec(ctx, `DELETE FROM goals WHERE id = $1 AND user_id = $2`, id, userID)
	if err != nil {
		return fmt.Errorf("delete goal %s: %w", id, err)
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

// Deposit adds to the user's goal. A repeated ID is a retry: it counts once,
// with the latest amount, since the user may have corrected it.
func (r *Repository) Deposit(ctx context.Context, userID, goalID string, d domain.Deposit) error {
	// The goal is looked up with its owner, so nobody can fill another's.
	var owned bool
	if err := r.pool.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM goals WHERE id = $1 AND user_id = $2)`, goalID, userID).Scan(&owned); err != nil {
		return fmt.Errorf("check goal %s: %w", goalID, err)
	}
	if !owned {
		return ErrNotFound
	}
	_, err := r.pool.Exec(ctx, `
		INSERT INTO goal_deposits (id, goal_id, amount, date) VALUES ($1, $2, $3, $4)
		ON CONFLICT (id) DO UPDATE SET amount = EXCLUDED.amount, date = EXCLUDED.date
		WHERE goal_deposits.goal_id = EXCLUDED.goal_id`, d.ID, goalID, d.Amount, d.Date)
	if err != nil {
		return fmt.Errorf("insert deposit %s: %w", d.ID, err)
	}
	return nil
}

// Undo removes one deposit of the user's goal.
func (r *Repository) Undo(ctx context.Context, userID, goalID, depositID string) error {
	tag, err := r.pool.Exec(ctx, `
		DELETE FROM goal_deposits d USING goals g
		WHERE d.id = $1 AND d.goal_id = $2 AND g.id = d.goal_id AND g.user_id = $3`, depositID, goalID, userID)
	if err != nil {
		return fmt.Errorf("delete deposit %s: %w", depositID, err)
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}
