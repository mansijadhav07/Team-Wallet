CREATE TABLE businesses (
  id          text PRIMARY KEY,
  name        text NOT NULL,
  created_at  timestamptz NOT NULL
);

CREATE TABLE users (
  id            text PRIMARY KEY,
  business_id   text NOT NULL REFERENCES businesses(id),
  email         text NOT NULL,
  password_hash text NOT NULL,
  created_at    timestamptz NOT NULL
);
CREATE UNIQUE INDEX users_email_key ON users (lower(email));

CREATE TABLE ledger_entries (
  id              text PRIMARY KEY,
  business_id     text NOT NULL REFERENCES businesses(id),
  type            text NOT NULL CHECK (type IN ('TOPUP', 'SPEND', 'REFUND')),
  amount          bigint NOT NULL CHECK (amount BETWEEN 1 AND 10000000),
  memo            text,
  refund_of       text REFERENCES ledger_entries(id),
  created_at      timestamptz NOT NULL,
  day             date NOT NULL,
  seq             integer NOT NULL CHECK (seq >= 1),
  previous_digest char(64) NOT NULL,
  digest          char(64) NOT NULL,
  CHECK ((type = 'REFUND') = (refund_of IS NOT NULL)),
  UNIQUE (business_id, day, seq),
  UNIQUE (business_id, day, previous_digest)
);
CREATE INDEX ledger_entries_refund_of_idx ON ledger_entries (refund_of);

-- Append-only: no code path may change or remove a ledger row.
CREATE FUNCTION ledger_entries_immutable() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'ledger_entries is append-only';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER ledger_entries_no_update_delete
  BEFORE UPDATE OR DELETE ON ledger_entries
  FOR EACH ROW EXECUTE FUNCTION ledger_entries_immutable();

CREATE TRIGGER ledger_entries_no_truncate
  BEFORE TRUNCATE ON ledger_entries
  FOR EACH STATEMENT EXECUTE FUNCTION ledger_entries_immutable();

CREATE TABLE idempotency_keys (
  business_id   text NOT NULL REFERENCES businesses(id),
  key           text NOT NULL,
  endpoint      text NOT NULL,
  request_hash  text NOT NULL,
  status_code   integer NOT NULL,
  response_body jsonb NOT NULL,
  created_at    timestamptz NOT NULL,
  PRIMARY KEY (business_id, key)
);
