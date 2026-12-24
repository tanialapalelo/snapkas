-- +goose Up
CREATE TABLE users (
    id         uuid PRIMARY KEY,
    email      text NOT NULL UNIQUE,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE categories (
    id      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    name    text NOT NULL,
    type    text NOT NULL CHECK (type IN ('expense', 'income')),
    emoji   text NOT NULL,
    colour  text NOT NULL,
    UNIQUE (user_id, name, type),
    UNIQUE (id, user_id, type)
);

CREATE TABLE transactions (
    id          uuid PRIMARY KEY,
    user_id     uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    type        text NOT NULL CHECK (type IN ('expense', 'income')),
    amount      bigint NOT NULL CHECK (amount > 0),
    merchant    text NOT NULL,
    date        date NOT NULL,
    category_id uuid NOT NULL,
    source      text NOT NULL DEFAULT '',
    created_at  timestamptz NOT NULL DEFAULT now(),
    -- the category must be the same user's and of the same type
    FOREIGN KEY (category_id, user_id, type) REFERENCES categories (id, user_id, type)
);

CREATE INDEX transactions_user_date ON transactions (user_id, date DESC);

-- Stand-in until accounts exist (ticket #5 removes it).
INSERT INTO users (id, email) VALUES ('00000000-0000-4000-8000-000000000001', 'dev@snapkas.local');

INSERT INTO categories (user_id, name, type, emoji, colour)
SELECT '00000000-0000-4000-8000-000000000001', name, type, emoji, colour
FROM (VALUES
    ('Food & drink', 'expense', '🍜', '#141415'),
    ('Transport', 'expense', '🛵', '#55555A'),
    ('Shopping', 'expense', '🛍️', '#8A8A8F'),
    ('Bills', 'expense', '🧾', '#B4B4B8'),
    ('Other', 'expense', '📦', '#D6D6D9'),
    ('Salary', 'income', '💼', '#3B82D6'),
    ('Other income', 'income', '💰', '#2268B8')
) AS defaults (name, type, emoji, colour);

-- +goose Down
DROP TABLE transactions;
DROP TABLE categories;
DROP TABLE users;
