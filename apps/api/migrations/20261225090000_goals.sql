-- +goose Up
CREATE TABLE goals (
    id         uuid PRIMARY KEY,
    user_id    uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    name       text NOT NULL,
    target     bigint NOT NULL CHECK (target > 0),
    due        date, -- first day of the month it is wanted by
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX goals_user ON goals (user_id);

-- Money set aside. It stays the user's, so it is not a transaction.
CREATE TABLE goal_deposits (
    id         uuid PRIMARY KEY,
    goal_id    uuid NOT NULL REFERENCES goals (id) ON DELETE CASCADE,
    amount     bigint NOT NULL CHECK (amount > 0),
    date       date NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX goal_deposits_goal ON goal_deposits (goal_id);

-- +goose Down
DROP TABLE goal_deposits;
DROP TABLE goals;
