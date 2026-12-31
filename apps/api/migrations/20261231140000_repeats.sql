-- +goose Up
-- Something that comes back, such as rent. It is asked about on its day and
-- never saved by itself.
CREATE TABLE repeats (
    id          uuid PRIMARY KEY,
    user_id     uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    type        text NOT NULL CHECK (type IN ('expense', 'income', 'moved')),
    amount      bigint NOT NULL CHECK (amount > 0),
    merchant    text NOT NULL,
    category_id uuid,
    source      text NOT NULL DEFAULT '',
    every       text NOT NULL CHECK (every IN ('week', 'month', 'year')),
    -- The first day it fell on. The later ones follow from it.
    starts      date NOT NULL,
    -- The last day that was answered: paid, or not this time.
    answered    date NOT NULL,
    created_at  timestamptz NOT NULL DEFAULT now(),
    CHECK ((type = 'moved') = (category_id IS NULL)),
    CHECK (answered >= starts),
    FOREIGN KEY (category_id, user_id, type) REFERENCES categories (id, user_id, type)
);
CREATE INDEX repeats_user ON repeats (user_id);

-- Places about which "does this come back?" was answered with no.
CREATE TABLE not_repeating (
    user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    key     text NOT NULL,
    PRIMARY KEY (user_id, key)
);

-- An entry that came from a repeat has the day it was due, which can be some
-- days from the day the bank shows.
ALTER TABLE transactions ADD COLUMN repeat_id uuid REFERENCES repeats (id) ON DELETE SET NULL;
CREATE INDEX transactions_repeat ON transactions (repeat_id) WHERE repeat_id IS NOT NULL;

-- +goose Down
ALTER TABLE transactions DROP COLUMN repeat_id;
DROP TABLE not_repeating;
DROP TABLE repeats;
