-- +goose Up
-- An empty hash never matches a password.
ALTER TABLE users ADD COLUMN password_hash text NOT NULL DEFAULT '';

CREATE TABLE sessions (
    token_hash bytea PRIMARY KEY,
    user_id    uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    expires_at timestamptz NOT NULL
);
CREATE INDEX sessions_user ON sessions (user_id);

-- The stand-in user goes, unless something was recorded under it: a migration
-- never destroys entries.
DELETE FROM users u
WHERE u.id = '00000000-0000-4000-8000-000000000001'
  AND NOT EXISTS (SELECT 1 FROM transactions t WHERE t.user_id = u.id);

-- +goose Down
DROP TABLE sessions;
ALTER TABLE users DROP COLUMN password_hash;
