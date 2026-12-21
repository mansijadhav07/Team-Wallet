-- Password reset links and "sign out everywhere" after a password change.
-- Bumped on every password change. A token carries the version it was issued under, so older tokens die.
ALTER TABLE users ADD COLUMN token_version integer NOT NULL DEFAULT 0;

CREATE TABLE password_reset_tokens (
  id          text PRIMARY KEY,
  user_id     text NOT NULL REFERENCES users(id),
  -- Only the SHA-256 of the token is stored, so a database leak does not leak usable links.
  token_hash  char(64) NOT NULL UNIQUE,
  created_at  timestamptz NOT NULL,
  expires_at  timestamptz NOT NULL,
  used_at     timestamptz
);
CREATE INDEX password_reset_tokens_user_idx ON password_reset_tokens (user_id, created_at);
