package repeat

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"

	"snapkas/api/internal/domain"
	"snapkas/api/internal/transaction"
)

const foreignKeyViolation = "23503"

// Repository is the Postgres Store.
type Repository struct{ pool *pgxpool.Pool }

// NewRepository returns a Repository on top of pool.
func NewRepository(pool *pgxpool.Pool) *Repository { return &Repository{pool: pool} }

const columns = `id::text, type, amount, merchant, COALESCE(category_id::text, ''), source, every, starts::text, answered::text`

// List implements Store.
func (r *Repository) List(ctx context.Context, userID string) ([]domain.Repeat, error) {
	rows, err := r.pool.Query(ctx, `SELECT `+columns+` FROM repeats WHERE user_id = $1 ORDER BY created_at, id`, userID)
	return collect(rows, err)
}

func collect(rows pgx.Rows, err error) ([]domain.Repeat, error) {
	if err != nil {
		return nil, fmt.Errorf("query repeats: %w", err)
	}
	list, err := pgx.CollectRows(rows, pgx.RowToStructByPos[domain.Repeat])
	if err != nil {
		return nil, fmt.Errorf("read repeats: %w", err)
	}
	return list, nil
}

// Save implements Store.
func (r *Repository) Save(ctx context.Context, userID string, item domain.Repeat) error {
	tag, err := r.pool.Exec(ctx, `
		INSERT INTO repeats (id, user_id, type, amount, merchant, category_id, source, every, starts, answered)
		VALUES ($1, $2, $3, $4, $5, NULLIF($6, '')::uuid, $7, $8, $9, $10)
		ON CONFLICT (id) DO UPDATE SET
			type = EXCLUDED.type, amount = EXCLUDED.amount, merchant = EXCLUDED.merchant, category_id = EXCLUDED.category_id,
			source = EXCLUDED.source, every = EXCLUDED.every, starts = EXCLUDED.starts, answered = EXCLUDED.answered
		WHERE repeats.user_id = EXCLUDED.user_id`,
		item.ID, userID, item.Type, item.Amount, item.Merchant, item.CategoryID, item.Source, item.Every, item.Starts, item.Answered)
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) && pgErr.Code == foreignKeyViolation {
		return invalid("unknown category for this type")
	}
	if err != nil {
		return fmt.Errorf("save repeat %s: %w", item.ID, err)
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

// Delete implements Store.
func (r *Repository) Delete(ctx context.Context, userID, id string) error {
	tag, err := r.pool.Exec(ctx, `DELETE FROM repeats WHERE id = $1 AND user_id = $2`, id, userID)
	if err != nil {
		return fmt.Errorf("delete repeat %s: %w", id, err)
	}
	if tag.RowsAffected() == 0 {
		return ErrNotFound
	}
	return nil
}

// Answer implements Store.
func (r *Repository) Answer(ctx context.Context, userID, id string, day time.Time, entry *domain.Transaction, check func(domain.Repeat) error) error {
	return pgx.BeginFunc(ctx, r.pool, func(tx pgx.Tx) error {
		// The lock makes a second answer wait, and then see the first.
		rows, err := tx.Query(ctx, `SELECT `+columns+` FROM repeats WHERE id = $1 AND user_id = $2 FOR UPDATE`, id, userID)
		list, err := collect(rows, err)
		if err != nil {
			return err
		}
		if len(list) == 0 {
			return ErrNotFound
		}
		if err := check(list[0]); err != nil {
			if errors.Is(err, ErrAnswered) && entry != nil {
				return sameAnswer(ctx, tx, userID, id, entry.ID, err)
			}
			return err
		}
		if _, err := tx.Exec(ctx, `UPDATE repeats SET answered = $3 WHERE id = $1 AND user_id = $2`, id, userID, day); err != nil {
			return fmt.Errorf("answer repeat %s: %w", id, err)
		}
		if entry == nil {
			return nil
		}
		if err := transaction.Insert(ctx, tx, userID, []domain.Transaction{*entry}); err != nil {
			return err
		}
		if _, err := tx.Exec(ctx, `UPDATE transactions SET repeat_id = $3 WHERE id = $1 AND user_id = $2`, entry.ID, userID, id); err != nil {
			return fmt.Errorf("link transaction %s: %w", entry.ID, err)
		}
		return nil
	})
}

// sameAnswer forgives an answer that is sent again after its reply got lost.
func sameAnswer(ctx context.Context, tx pgx.Tx, userID, id, entryID string, otherwise error) error {
	var saved bool
	if err := tx.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM transactions WHERE id = $1 AND user_id = $2 AND repeat_id = $3)`, entryID, userID, id).Scan(&saved); err != nil {
		return fmt.Errorf("look for transaction %s: %w", entryID, err)
	}
	if saved {
		return nil
	}
	return otherwise
}

// Entries implements Store.
func (r *Repository) Entries(ctx context.Context, userID string, amounts []int64, from, to time.Time) ([]domain.Transaction, error) {
	rows, err := r.pool.Query(ctx, `
		SELECT id::text, type, amount, merchant, date::text, COALESCE(category_id::text, ''), source
		FROM transactions
		WHERE user_id = $1 AND date >= $2 AND date <= $3 AND amount = ANY($4::bigint[])
		ORDER BY date, id`, userID, from, to, amounts)
	if err != nil {
		return nil, fmt.Errorf("query entries of repeats: %w", err)
	}
	list, err := pgx.CollectRows(rows, pgx.RowToStructByPos[domain.Transaction])
	if err != nil {
		return nil, fmt.Errorf("read entries of repeats: %w", err)
	}
	return list, nil
}

// Monthly implements Store. It looks at this month and the three before it, and
// takes what came once in each of three or four months that follow each other.
func (r *Repository) Monthly(ctx context.Context, userID string, today time.Time) ([]domain.Repeat, error) {
	month := time.Date(today.Year(), today.Month(), 1, 0, 0, 0, 0, time.UTC)
	rows, err := r.pool.Query(ctx, `
		SELECT '', type, (array_agg(amount ORDER BY date DESC))[1], (array_agg(merchant ORDER BY date DESC))[1],
			COALESCE((array_agg(category_id::text ORDER BY date DESC))[1], ''), (array_agg(source ORDER BY date DESC))[1],
			'month', max(date)::text, max(date)::text
		FROM (SELECT *, extract(year FROM date) * 12 + extract(month FROM date) AS month, extract(day FROM date) AS day FROM transactions
			WHERE user_id = $1 AND date >= $2 AND date <= $3 AND type <> 'moved') AS recent
		GROUP BY lower(merchant), type
		HAVING count(*) >= 3 AND count(DISTINCT month) = count(*) AND max(month) - min(month) = count(*) - 1
			AND max(date) >= $4 AND max(day) - min(day) <= 4 AND max(amount) <= min(amount) * 1.1
		ORDER BY max(amount) DESC, lower(merchant)`, userID, month.AddDate(0, -3, 0), today, month.AddDate(0, -1, 0))
	return collect(rows, err)
}

// Declined implements Store.
func (r *Repository) Declined(ctx context.Context, userID string) ([]string, error) {
	rows, err := r.pool.Query(ctx, `SELECT key FROM not_repeating WHERE user_id = $1`, userID)
	if err != nil {
		return nil, fmt.Errorf("query declined places: %w", err)
	}
	list, err := pgx.CollectRows(rows, pgx.RowTo[string])
	if err != nil {
		return nil, fmt.Errorf("read declined places: %w", err)
	}
	return list, nil
}

// Decline implements Store.
func (r *Repository) Decline(ctx context.Context, userID, key string) error {
	if _, err := r.pool.Exec(ctx, `INSERT INTO not_repeating (user_id, key) VALUES ($1, $2) ON CONFLICT DO NOTHING`, userID, key); err != nil {
		return fmt.Errorf("decline a place: %w", err)
	}
	return nil
}
