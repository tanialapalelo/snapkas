-- +goose Up
-- The user's own order, and what a category may cost in a month.
ALTER TABLE categories ADD COLUMN position integer NOT NULL DEFAULT 0;
ALTER TABLE categories ADD COLUMN month_limit bigint CHECK (month_limit > 0);

-- The order that was shown so far.
UPDATE categories c SET position = o.position
FROM (SELECT id, row_number() OVER (PARTITION BY user_id, type ORDER BY name) AS position FROM categories) AS o
WHERE o.id = c.id;

-- +goose Down
ALTER TABLE categories DROP COLUMN month_limit;
ALTER TABLE categories DROP COLUMN position;
