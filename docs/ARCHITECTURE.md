# Architecture

```
web (Vercel, React SPA) --HTTPS, Bearer JWT--> api (Render, Fastify) --> Postgres (Neon)
```

## Layout
```
api/src/app.ts            build Fastify app (used by server and tests)
api/src/server.ts         listen
api/src/config.ts         env parsing (DATABASE_URL, JWT_SECRET, PORT, CORS_ORIGIN)
api/src/db/               pool, migrate runner; api/migrations/*.sql
api/src/lib/digest.ts     sha256hex, genesisDigest, entryDigest, verifyChain (pure)
api/src/lib/time.ts       toMs, istDay, nowFromRequest
api/src/lib/errors.ts     AppError + handler
api/src/lib/idempotency.ts request hash, endpoint key
api/src/services/ledger.ts transactional write path
api/src/routes/           auth, wallet, money, ledger, entries
api/test/                 vitest suites
web/src/{api,pages,components,lib}
```

## Schema
```sql
businesses(id text pk, name text, created_at timestamptz)
users(id text pk, business_id fk, email text, password_hash text, created_at)
  unique index on lower(email)

ledger_entries(
  id text pk, business_id fk, type text check in ('TOPUP','SPEND','REFUND'),
  amount bigint check (amount between 1 and 10000000), memo text null,
  refund_of text null references ledger_entries(id),
  created_at timestamptz, day date, seq int,
  previous_digest char(64), digest char(64),
  unique (business_id, day, seq),
  unique (business_id, day, previous_digest))
  -- BEFORE UPDATE OR DELETE trigger raises (append-only)
  -- check: (type='REFUND') = (refund_of is not null)

idempotency_keys(
  business_id, key text, endpoint text, request_hash text,
  status_code int, response_body jsonb, created_at,
  primary key (business_id, key))
```
`created_at` is stored as `timestamptz` with ms values; API formats via `toISOString()`.
Digest is computed in the app from the same ms-precise value that is stored and returned.

## Write path (topup / spend / refund)
Single transaction:
1. `SELECT id FROM businesses WHERE id=$1 FOR UPDATE` — serialises all writes for that business.
2. Look up `(business_id, key)` in `idempotency_keys`: same endpoint+hash -> return stored status/body; otherwise `422 IDEMPOTENCY_MISMATCH`.
3. Domain check: spend -> balance (`SUM` over ledger) >= amount; refund -> spend exists in this business and is type SPEND, else 404; sum of prior refunds + amount <= spend amount, else 409.
4. Read last entry for `(business_id, day)` -> `seq+1`, `previousDigest` (or genesis).
5. Compute digest, insert entry.
6. Store response in `idempotency_keys` (201 and domain 404/409 results), commit.

Validation (400) and auth (401) failures happen before the transaction and are not stored.

## Order of checks
401 auth -> 400 key/body validation -> (tx) idempotency lookup -> 404 -> 409 domain.

## Tenancy
JWT payload `{sub: userId, biz: businessId}`; business id never read from request input. All SQL filters `business_id`.

## Verify
Pure `verifyChain(businessId, day, entries)` walks by seq: expected seq = i+1, previousDigest equals prior digest (or genesis), stored digest equals recomputed. First failing entry -> `firstBadEntryId`. A deleted tail entry cannot be detected from chain data alone (documented in DECISIONS.md).

## Frontend design
- TanStack Query; `queryClient.clear()` and router reset on logout; token in memory + sessionStorage.
- Each form generates one `crypto.randomUUID()` key per user action, kept across retries of that action, submit button disabled while pending.
- Money formatting via `Intl.NumberFormat('en-IN')`; time via `Intl.DateTimeFormat` with `timeZone: 'Asia/Kolkata'`.
