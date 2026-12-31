-- +goose Up
-- The last category the user gave a place, for each direction. key is the name
-- in lower case, its words joined by single spaces (place.Key).
CREATE TABLE places (
    user_id     uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    key         text NOT NULL,
    type        text NOT NULL CHECK (type IN ('expense', 'income', 'moved')),
    category_id uuid,
    chosen_at   timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, key, type),
    CHECK ((type = 'moved') = (category_id IS NULL)),
    FOREIGN KEY (category_id, user_id, type) REFERENCES categories (id, user_id, type) ON DELETE CASCADE
);

CREATE INDEX places_user_chosen ON places (user_id, chosen_at DESC);

-- What was recorded so far is remembered too.
INSERT INTO places (user_id, key, type, category_id, chosen_at)
SELECT DISTINCT ON (user_id, key, type) user_id, key, type, category_id, created_at
FROM (
    SELECT user_id, type, category_id, created_at, date,
        trim(regexp_replace(lower(merchant), '[^[:alnum:]]+', ' ', 'g')) AS key
    FROM transactions
) AS named
WHERE key <> ''
ORDER BY user_id, key, type, date DESC, created_at DESC;

-- +goose Down
DROP TABLE places;
