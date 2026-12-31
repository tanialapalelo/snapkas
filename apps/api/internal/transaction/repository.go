package transaction

import (
	"context"
	"errors"
	"fmt"
	"regexp"
	"slices"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"

	"snapkas/api/internal/domain"
	"snapkas/api/internal/place"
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
	return pgx.BeginFunc(ctx, r.pool, func(tx pgx.Tx) error { return Insert(ctx, tx, userID, []domain.Transaction{t}) })
}

// Insert writes the rows in one statement. A repeat of the same id is a retry,
// possibly after the user corrected something, so the latest values win.
// Another user's row is left alone, and reported.
func Insert(ctx context.Context, tx pgx.Tx, userID string, list []domain.Transaction) error {
	n := len(list)
	ids, types, merchants, dates, categories, sources := make([]string, n), make([]string, n), make([]string, n), make([]string, n), make([]string, n), make([]string, n)
	amounts := make([]int64, n)
	for i, t := range list {
		ids[i], types[i], merchants[i], dates[i], categories[i], sources[i] = t.ID, string(t.Type), t.Merchant, t.Date, t.CategoryID, t.Source
		amounts[i] = int64(t.Amount)
	}
	tag, err := tx.Exec(ctx, `
		INSERT INTO transactions (id, user_id, type, amount, merchant, date, category_id, source)
		SELECT id::uuid, $1, type, amount, merchant, date::date, NULLIF(category, '')::uuid, source
		FROM unnest($2::text[], $3::text[], $4::bigint[], $5::text[], $6::text[], $7::text[], $8::text[])
			AS new (id, type, amount, merchant, date, category, source)
		ON CONFLICT (id) DO UPDATE SET
			type = EXCLUDED.type, amount = EXCLUDED.amount, merchant = EXCLUDED.merchant,
			date = EXCLUDED.date, category_id = EXCLUDED.category_id, source = EXCLUDED.source
		WHERE transactions.user_id = EXCLUDED.user_id`,
		userID, ids, types, amounts, merchants, dates, categories, sources)
	if isUnknownCategory(err) {
		return fmt.Errorf("%w: unknown category for this type", ErrInvalid)
	}
	if err != nil {
		return fmt.Errorf("insert %d transactions: %w", n, err)
	}
	if tag.RowsAffected() != int64(n) {
		return ErrNotFound
	}
	return remember(ctx, tx, userID, list)
}

// remember keeps the category each place was given. Of several entries from one
// place the last one counts.
func remember(ctx context.Context, tx pgx.Tx, userID string, list []domain.Transaction) error {
	keys, types, categories := make([]string, len(list)), make([]string, len(list)), make([]string, len(list))
	for i, t := range list {
		keys[i], types[i], categories[i] = place.Key(t.Merchant), string(t.Type), t.CategoryID
	}
	_, err := tx.Exec(ctx, `
		INSERT INTO places (user_id, key, type, category_id, chosen_at)
		SELECT DISTINCT ON (key, type) $1::uuid, key, type, NULLIF(category, '')::uuid, clock_timestamp()
		FROM unnest($2::text[], $3::text[], $4::text[]) WITH ORDINALITY AS new (key, type, category, position)
		WHERE key <> ''
		ORDER BY key, type, position DESC
		ON CONFLICT (user_id, key, type) DO UPDATE SET category_id = EXCLUDED.category_id, chosen_at = EXCLUDED.chosen_at`,
		userID, keys, types, categories)
	if err != nil {
		return fmt.Errorf("remember %d places: %w", len(list), err)
	}
	return nil
}

// maxPlaces bounds what is remembered. The oldest choices are left out.
const maxPlaces = 1000

// Places implements Store.
func (r *Repository) Places(ctx context.Context, userID string) ([]domain.Place, error) {
	rows, err := r.pool.Query(ctx, `
		SELECT key, type, COALESCE(category_id::text, '') FROM places
		WHERE user_id = $1 ORDER BY chosen_at DESC, key, type LIMIT $2`, userID, maxPlaces)
	if err != nil {
		return nil, fmt.Errorf("query places: %w", err)
	}
	list, err := pgx.CollectRows(rows, pgx.RowToStructByPos[domain.Place])
	if err != nil {
		return nil, fmt.Errorf("read places: %w", err)
	}
	return list, nil
}

const (
	// maxOften is how many buttons "Again" has, minOften when a thing is one.
	maxOften = 5
	minOften = 2
	// maxSources bounds the wallets that are known by name.
	maxSources = 20
)

// Habits implements Store.
func (r *Repository) Habits(ctx context.Context, userID string, since time.Time) (domain.Habits, error) {
	places, err := r.Places(ctx, userID)
	if err != nil {
		return domain.Habits{}, err
	}
	// The usual amount and wallet, with the latest spelling and category.
	rows, err := r.pool.Query(ctx, `
		SELECT (array_agg(merchant ORDER BY date DESC, created_at DESC))[1], type,
			mode() WITHIN GROUP (ORDER BY amount),
			COALESCE((array_agg(category_id::text ORDER BY date DESC, created_at DESC))[1], ''),
			mode() WITHIN GROUP (ORDER BY source)
		FROM transactions WHERE user_id = $1 AND date >= $2
		GROUP BY lower(merchant), type HAVING count(*) >= $3
		ORDER BY count(*) DESC, max(date) DESC, lower(merchant) LIMIT $4`, userID, since, minOften, maxOften)
	if err != nil {
		return domain.Habits{}, fmt.Errorf("query habits: %w", err)
	}
	often, err := pgx.CollectRows(rows, pgx.RowToStructByPos[domain.Often])
	if err != nil {
		return domain.Habits{}, fmt.Errorf("read habits: %w", err)
	}
	rows, err = r.pool.Query(ctx, `
		SELECT source FROM transactions WHERE user_id = $1 AND date >= $2 AND source <> ''
		GROUP BY source ORDER BY count(*) DESC, source LIMIT $3`, userID, since, maxSources)
	if err != nil {
		return domain.Habits{}, fmt.Errorf("query sources: %w", err)
	}
	sources, err := pgx.CollectRows(rows, pgx.RowTo[string])
	if err != nil {
		return domain.Habits{}, fmt.Errorf("read sources: %w", err)
	}
	var last string
	if err := r.pool.QueryRow(ctx, `SELECT COALESCE(max(date)::text, '') FROM transactions WHERE user_id = $1`, userID).Scan(&last); err != nil {
		return domain.Habits{}, fmt.Errorf("query the last entry: %w", err)
	}
	return domain.Habits{Places: places, Often: often, Sources: sources, Last: last}, nil
}

// CreateAll implements Store.
func (r *Repository) CreateAll(ctx context.Context, userID string, entries []domain.Transaction, near NearRange, refuse func(saved []Saved) error) error {
	return pgx.BeginFunc(ctx, r.pool, func(tx pgx.Tx) error {
		// Two tabs that save the same picture at once: the second waits here, and
		// then finds what the first one saved.
		if _, err := tx.Exec(ctx, `SELECT pg_advisory_xact_lock(hashtextextended($1, 0))`, userID); err != nil {
			return fmt.Errorf("lock the user's entries: %w", err)
		}
		saved, err := listNear(ctx, tx, userID, near)
		if err != nil {
			return err
		}
		if err := refuse(saved); err != nil {
			return err
		}
		return Insert(ctx, tx, userID, entries)
	})
}

// Near implements Store.
func (r *Repository) Near(ctx context.Context, userID string, near NearRange) ([]Saved, error) {
	return listNear(ctx, r.pool, userID, near)
}

type querier interface {
	Query(ctx context.Context, sql string, args ...any) (pgx.Rows, error)
}

func listNear(ctx context.Context, db querier, userID string, near NearRange) ([]Saved, error) {
	rows, err := db.Query(ctx, `
		SELECT id::text, type, amount, merchant, date::text, COALESCE(category_id::text, ''), source, repeat_id IS NOT NULL
		FROM transactions
		WHERE user_id = $1 AND date >= $2 AND date <= $3 AND amount = ANY($4::bigint[])
		ORDER BY date, created_at, id`, userID, near.From, near.To, near.Amounts)
	if err != nil {
		return nil, fmt.Errorf("query near transactions: %w", err)
	}
	list, err := pgx.CollectRows(rows, pgx.RowToStructByPos[Saved])
	if err != nil {
		return nil, fmt.Errorf("read near transactions: %w", err)
	}
	return list, nil
}

// matching is the WHERE clause of every filtered read. Its arguments come from
// filterArgs.
const matching = `
	WHERE user_id = $1 AND date >= $2 AND date <= $3
		AND ($4 = '' OR type::text = $4)
		AND ($5 = '' OR category_id::text = $5)
		AND ($6 = '' OR strpos(lower(merchant), lower($6)) > 0 OR strpos(lower(source), lower($6)) > 0
			OR ($7 <> '' AND strpos(amount::text, $7) > 0))`

var amountSearch = regexp.MustCompile(`^(?i:rp)?[ .]*[0-9][0-9.]*$`)

func filterArgs(userID string, f domain.Filter) []any {
	// "25.000" and "Rp 25000" find the amount; a shop name with a digit does not.
	digits := ""
	if amountSearch.MatchString(f.Query) {
		digits = strings.Map(func(r rune) rune {
			if r >= '0' && r <= '9' {
				return r
			}
			return -1
		}, f.Query)
	}
	return []any{userID, f.From, f.To, string(f.Type), f.CategoryID, f.Query, digits}
}

// List returns a page of the matching transactions, newest first.
func (r *Repository) List(ctx context.Context, userID string, f domain.Filter, page int) (domain.Page, error) {
	// One row beyond the page says whether there is another.
	rows, err := r.pool.Query(ctx, `
		SELECT id::text, type, amount, merchant, date::text, COALESCE(category_id::text, ''), source
		FROM transactions`+matching+`
		ORDER BY date DESC, created_at DESC, id
		LIMIT $8 OFFSET $9`, append(filterArgs(userID, f), PageSize+1, (page-1)*PageSize)...)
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
	days, err := r.days(ctx, userID, f)
	if err != nil {
		return domain.Page{}, err
	}
	totals := make(map[string]domain.Amounts, len(days))
	for _, day := range days {
		totals[day.Date] = day.Amounts
	}
	return domain.Page{Transactions: list, HasMore: more, DayTotals: totals}, nil
}

// days totals each date that has a matching transaction, oldest first.
func (r *Repository) days(ctx context.Context, userID string, f domain.Filter) ([]domain.Day, error) {
	rows, err := r.pool.Query(ctx, `
		SELECT date::text,
			COALESCE(SUM(amount) FILTER (WHERE type = 'expense'), 0)::bigint,
			COALESCE(SUM(amount) FILTER (WHERE type = 'income'), 0)::bigint
		FROM transactions`+matching+`
		GROUP BY date ORDER BY date`, filterArgs(userID, f)...)
	if err != nil {
		return nil, fmt.Errorf("query day totals: %w", err)
	}
	days, err := pgx.CollectRows(rows, func(row pgx.CollectableRow) (domain.Day, error) {
		var d domain.Day
		err := row.Scan(&d.Date, &d.Spent, &d.Income)
		return d, err
	})
	if err != nil {
		return nil, fmt.Errorf("read day totals: %w", err)
	}
	return days, nil
}

// Stats totals the dates from..to by day and by category.
func (r *Repository) Stats(ctx context.Context, userID string, from, to time.Time) (domain.Stats, error) {
	days, err := r.days(ctx, userID, domain.Filter{From: from, To: to})
	if err != nil {
		return domain.Stats{}, err
	}
	// Ties are broken by id, so the order never changes between requests.
	rows, err := r.pool.Query(ctx, `
		SELECT category_id::text, SUM(amount)::bigint AS total
		FROM transactions
		WHERE user_id = $1 AND date >= $2 AND date <= $3 AND type = 'expense'
		GROUP BY category_id ORDER BY total DESC, category_id`, userID, from, to)
	if err != nil {
		return domain.Stats{}, fmt.Errorf("query category totals: %w", err)
	}
	categories, err := pgx.CollectRows(rows, pgx.RowToStructByPos[domain.CategoryTotal])
	if err != nil {
		return domain.Stats{}, fmt.Errorf("read category totals: %w", err)
	}
	// A day on which money only moved has nothing to total.
	days = slices.DeleteFunc(days, func(d domain.Day) bool { return d.Amounts == domain.Amounts{} })
	return domain.Stats{Days: days, Categories: categories}, nil
}

// Update rewrites the row with t.ID, only if it is the user's.
func (r *Repository) Update(ctx context.Context, userID string, t domain.Transaction) error {
	return pgx.BeginFunc(ctx, r.pool, func(tx pgx.Tx) error {
		if err := update(ctx, tx, userID, t); err != nil {
			return err
		}
		return remember(ctx, tx, userID, []domain.Transaction{t})
	})
}

func update(ctx context.Context, tx pgx.Tx, userID string, t domain.Transaction) error {
	tag, err := tx.Exec(ctx, `
		UPDATE transactions
		SET type = $3, amount = $4, merchant = $5, date = $6, category_id = NULLIF($7, '')::uuid, source = $8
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

// Categories returns the user's categories in the user's order, spending first.
func (r *Repository) Categories(ctx context.Context, userID string) ([]domain.Category, error) {
	rows, err := r.pool.Query(ctx, `
		SELECT c.id::text, c.name, c.type, c.emoji, COALESCE(c.month_limit, 0),
			EXISTS (SELECT 1 FROM transactions t WHERE t.category_id = c.id) OR EXISTS (SELECT 1 FROM repeats p WHERE p.category_id = c.id)
		FROM categories c
		WHERE c.user_id = $1 ORDER BY c.type, c.position, c.name`, userID)
	if err != nil {
		return nil, fmt.Errorf("query categories: %w", err)
	}
	list, err := pgx.CollectRows(rows, pgx.RowToStructByPos[domain.Category])
	if err != nil {
		return nil, fmt.Errorf("read categories: %w", err)
	}
	return list, nil
}
