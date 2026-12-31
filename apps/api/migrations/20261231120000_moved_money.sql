-- +goose Up
-- Money that only moves between the user's own accounts. It is in no total and
-- has no category.
ALTER TABLE transactions DROP CONSTRAINT transactions_type_check;
ALTER TABLE transactions ADD CONSTRAINT transactions_type_check CHECK (type IN ('expense', 'income', 'moved'));
ALTER TABLE transactions ALTER COLUMN category_id DROP NOT NULL;
ALTER TABLE transactions ADD CONSTRAINT transactions_moved_has_no_category CHECK ((type = 'moved') = (category_id IS NULL));

-- +goose Down
-- Fails while there is moved money: going back must not delete entries.
ALTER TABLE transactions DROP CONSTRAINT transactions_moved_has_no_category;
ALTER TABLE transactions ALTER COLUMN category_id SET NOT NULL;
ALTER TABLE transactions DROP CONSTRAINT transactions_type_check;
ALTER TABLE transactions ADD CONSTRAINT transactions_type_check CHECK (type IN ('expense', 'income'));
