-- jsonb reorders object keys, so a replayed response would differ byte-for-byte from the original.
-- Plain json keeps the text exactly as stored.
ALTER TABLE idempotency_keys ALTER COLUMN response_body TYPE json USING response_body::json;
