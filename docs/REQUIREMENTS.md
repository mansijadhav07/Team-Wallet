# Requirements (distilled from the Legatio assessment)

Source of truth for contracts. Paraphrased from the assessment brief; the PDF itself is confidential and not committed.

## Rules
- Individual take-home; deadline Tue 22 Dec 2026 23:59 IST. Hidden test suite runs against the live API; every rule and edge case is tested.
- Fake data only. No secrets in the repo. No seed data. No login wall in front of the API.
- Both API and web must be on public HTTPS and stay up until Thu 31 Dec 2026. `/health` must answer within 60 s of first request.
- Deliverables: repo (private + collaborator `ommo007`, or public), incremental commits, README.md, DECISIONS.md. Email om@legatio.co with subject "Team Wallet: your full name": API URL, web URL, repo URL, final commit SHA.

## Domain rules
### Businesses and users
1. Signup creates a business and its first user. A user belongs to exactly one business.
2. All data belongs to one business; never visible/changeable across businesses.
3. Another business's resource -> `404 NOT_FOUND`, same as nonexistent. Never 403.

### Money
1. Amounts are integer paise in a field named `amount`.
2. Valid amount: integer 1..10,000,000, else `400 VALIDATION`.
3. Types: `TOPUP`, `SPEND`, `REFUND`; amount always positive.
4. Balance = topups - spends + refunds, computed from the ledger (no stored balance).
5. Spend that would make balance < 0 -> `409 INSUFFICIENT_FUNDS`; must hold under concurrency.
6. A spend can be refunded partly or fully. Refund larger than the spend -> `409 REFUND_EXCEEDS_SPEND`. Refunding a non-spend -> `404 NOT_FOUND`.
7. Ledger entries are never updated or deleted by any code path.

### Idempotency
1. Money writes (topup, spend, refund) require `Idempotency-Key`, 1..64 chars; missing -> `400 VALIDATION`.
2. Same key + same body + same business -> original response (same status, same entry), nothing new written, even when concurrent.
3. Same key + different body, or different endpoint -> `422 IDEMPOTENCY_MISMATCH`.
4. Keys are scoped per business.

### Time
1. Timestamps: UTC ISO 8601 with milliseconds and trailing `Z`.
2. A day = IST (UTC+05:30) midnight-to-midnight, written `YYYY-MM-DD`.
3. Every write accepts optional `X-Clock` (ISO UTC instant) used as "now" for `createdAt` and `day`.

## API
All JSON. Everything except health/signup/login needs `Authorization: Bearer <token>`; missing/invalid -> `401 UNAUTHENTICATED`.
Error body: `{"code": "...", "detail": "..."}`.

| Method + path | Body | Success | Errors |
|---|---|---|---|
| GET /health | none | 200 `{ok:true}` | none |
| POST /api/signup | businessName, email, password (8+) | 201 `{token, businessId, userId}` | 400 VALIDATION, 409 EMAIL_TAKEN |
| POST /api/login | email, password | 200 `{token}` | 401 INVALID_CREDENTIALS (same for unknown email and wrong password) |
| GET /api/wallet | none | 200 `{balance}` (paise) | 401 |
| POST /api/topups | amount | 201 entry | 400, 401, 422 IDEMPOTENCY_MISMATCH |
| POST /api/spends | amount, memo? (<=140) | 201 entry | 400, 401, 422, 409 INSUFFICIENT_FUNDS |
| POST /api/spends/{id}/refunds | amount | 201 entry | 400, 401, 422, 404 NOT_FOUND, 409 REFUND_EXCEEDS_SPEND |
| GET /api/entries/{id} | none | 200 entry | 401, 404 NOT_FOUND |
| GET /api/ledger?day= | none | 200 `{day, entries}` | 400, 401 |
| GET /api/ledger/verify?day= | none | 200 `{day, ok, count, lastDigest, firstBadEntryId}` | 400, 401 |

- `entries` ordered by `seq` ascending; `day` defaults to today in IST (also for verify).
- `lastDigest` = digest of the last entry that day, or the genesis digest if none. `firstBadEntryId` = id of the first bad entry, else `null`.
- `seq` counts per business per day starting at 1, no gaps.

### Entry object
```json
{ "id": "...", "type": "TOPUP|SPEND|REFUND", "amount": 25000, "memo": "string|null",
  "refundOf": "spend id|null", "createdAt": "2026-12-20T09:15:02.114Z", "day": "2026-12-20",
  "seq": 4, "previousDigest": "64 hex", "digest": "64 hex" }
```

## Digest chain
- `sha256hex(s)` = SHA-256 of UTF-8 `s`, lowercase hex. `\n` is one newline.
- `genesis(businessId, day) = sha256hex("genesis\n" + businessId + "\n" + day)`
- First entry of the day: `previousDigest = genesis`. Later: digest of the previous entry by seq.
- `digest = sha256hex(previousDigest\nid\ntype\namount\ncreatedAt\nbusinessId)` (amount as plain integer, createdAt exactly as returned).
- Chain never forks, even under concurrency.
- Verify recomputes from stored data, reports first bad entry; must catch a changed field, a deleted entry, a swapped order. Repo must include automated tests proving it.
- Worked example: business `biz_demo`, entry `ent_001`, TOPUP 100000 at `2026-12-20T18:45:00.000Z` (= 2026-12-21 IST):
  - genesis `354c36834472c1f48a796d9a2cc807d6eb8c08280118585712572ef64795b114`
  - digest `9da402d550c532b7fc85358ce15b50c1760b14408bf3ffb5ca7d2e84dd5b821b`

## Frontend
1. Sign up, log in, log out.
2. Wallet screen: balance in rupees, Indian grouping (₹1,00,000.00); top-up and spend forms (optional memo).
3. Ledger screen: one day's entries newest first; day picker defaulting to today IST; all times in IST; verify result shown as "Verified" or "Broken at entry …".
4. Refund action on each spend row: asks amount, shows API error if refused.
5. No double charges: double-click or network retry never creates two entries; one user action = one idempotency key.
6. Clean switching: after logout/login as another business nothing from the previous business shows, not even briefly.
7. Plain-words error messages next to the form that caused them.
8. Keyboard-usable, labelled inputs, works at 360 px width.
