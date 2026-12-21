# Compliance audit

Every rule in `docs/REQUIREMENTS.md`, with the evidence for it. "Test" names are in `api/test/` unless noted.
Status: PASS (automated test), MANUAL (checked by hand or in a real browser), OPEN (cannot be done before deployment).

## Businesses and users
| Rule | Status | Evidence |
|---|---|---|
| Signup creates business and first user | PASS | auth.test: "creates business and user" |
| Another business's data is invisible | PASS | ledger.test: "only shows the caller's own entries", audit.test: replay isolation |
| Cross-tenant resource is 404, never 403 | PASS | ledger.test: cross-business entry equals a missing one; money.test: refund of another business's spend |

## Money
| Rule | Status | Evidence |
|---|---|---|
| Amounts are integer paise in `amount` | PASS | money.test: amount validation (strings, floats, booleans, null rejected) |
| Valid range 1..10,000,000, else 400 VALIDATION | PASS | money.test: bounds 1 and 10,000,000, 0, -5, 10,000,001 |
| Types TOPUP, SPEND, REFUND; amount positive | PASS | DB CHECK constraints; money.test entry shape |
| Balance from the ledger, no stored column | PASS | `getBalance` is a SUM; no balance column exists (migrations) |
| Overdraft is 409, even under concurrency | PASS | money.test: 50 simultaneous spends, exactly 10 succeed |
| Partial and full refunds; larger is 409 REFUND_EXCEEDS_SPEND | PASS | money.test: refunds, concurrent refunds |
| Refunding a non-spend is 404 | PASS | money.test: topup, refund, unknown id, other business |
| Entries never updated or deleted | PASS | money.test "immutability": trigger rejects UPDATE, DELETE, TRUNCATE; no code path issues them |

## Idempotency
| Rule | Status | Evidence |
|---|---|---|
| Key required, 1 to 64 characters | PASS | money.test: missing, empty, 65 chars rejected; 64 and 1 accepted |
| Same key and body replays status and entry | PASS | money.test: replay; 25 simultaneous identical requests create one entry |
| Different body or endpoint is 422 | PASS | money.test: mismatch cases, different memo, different spend id |
| Keys scoped per business | PASS | money.test: "keys are scoped to a business" |

## Time
| Rule | Status | Evidence |
|---|---|---|
| UTC ISO with ms and Z | PASS | money.test: createdAt format regex |
| Day is IST midnight to midnight | PASS | unit.test and money.test: 18:29:59.999Z vs 18:30:00.000Z |
| X-Clock overrides "now" for createdAt and day | PASS | money.test: X-Clock cases; invalid X-Clock is 400 |

## API
| Endpoint | Status | Evidence |
|---|---|---|
| GET /health | PASS | auth.test |
| POST /api/signup (400, 409) | PASS | auth.test incl. case-insensitive and simultaneous duplicates |
| POST /api/login (401 same for unknown and wrong) | PASS | auth.test: identical bodies |
| GET /api/wallet | PASS | money.test |
| POST topups, spends, refunds with all listed errors | PASS | money.test |
| GET /api/entries/{id} | PASS | ledger.test |
| GET /api/ledger and /verify, default day IST, 400 on bad day | PASS | ledger.test, audit.test |
| 401 UNAUTHENTICATED on missing or invalid token | PASS | money.test, ledger.test |
| Every error body is `{code, detail}` | PASS | audit.test: exact keys |
| seq per business and day, no gaps, entries by seq ascending | PASS | money.test concurrency, ledger.test |

## Digest chain
| Rule | Status | Evidence |
|---|---|---|
| Genesis and entry digest match the worked example | PASS | unit.test: both digests equal the spec's values |
| previousDigest links, no fork under concurrency | PASS | money.test: 40 concurrent writes; DB unique (business, day, previous_digest) |
| Verify catches changed field, deleted entry, swapped order | PASS | verify.test (pure) and ledger.test (real database) |
| Verify output: day, ok, count, lastDigest, firstBadEntryId | PASS | ledger.test |

## Frontend
| Rule | Status | Evidence |
|---|---|---|
| Sign up, log in, log out | PASS | web/e2e |
| Indian balance format, top-up and spend forms | PASS | web unit tests, web/e2e |
| Ledger: one day, newest first, IST, day picker, Verified or Broken | PASS | web/e2e |
| Refund action with API error shown | PASS | web/e2e |
| No double charges, one key per action | PASS | web unit (ActionGuard), web/e2e (double-click, lost reply) |
| Clean switching between businesses | PASS | web/e2e: DOM observed after logout, nothing leaks |
| Plain-words errors next to the form | PASS | web/e2e |
| Keyboard, labels, 360 px | PASS | web/e2e (360 px, labels, keyboard top-up) |

## Beyond the brief
Verify-it-yourself, receipts, rupee smart input, CSV export and print statement are front-end only and use the existing endpoints, so the graded API contract is unchanged (see DECISIONS.md). The 103-check black-box script in `api/test/blackbox_grader.py` confirms the API against the PDF independently of the project's own tests.

## Deployment and submission
| Item | Status |
|---|---|
| API and web on public HTTPS, kept up to 31 Dec | OPEN, needs the owner's approval to deploy |
| /health within 60 s of first request | OPEN, verify after deploy (cold start) |
| No secrets in repo | PASS, `.gitignore` excludes env files; secrets are host env vars |
| README with URLs, tests, overdraft and retry notes | PARTIAL, URLs to fill after deploy |
| DECISIONS.md with assumptions, failures, AI usage | PASS |
| Email to om@legatio.co with URLs and final SHA | OPEN, owner sends |

## Issues found by this audit (fixed)
1. A dropped idle database connection would have crashed the server (unhandled pool error event). Added a handler and idle timeouts.
2. The memo limit counted UTF-16 units, so a 140-character memo containing emoji was rejected. It now counts characters.
3. Earlier, during M2: replays were not byte-identical because of `jsonb` key reordering. Fixed with migration 002.

## Known limits (documented, not hidden)
- A deleted last entry of a day cannot be detected from that day's chain alone (DECISIONS.md, assumption 10).
- Assumptions on points the brief leaves open are listed in DECISIONS.md and should be confirmed with the assessors.

## Account features
Beyond the brief and outside the graded contract. They do not change any graded endpoint, body or status code; the 103 original black-box checks still pass with them present. The extra public paths (`/api/forgot-password`, `/api/reset-password`) are recorded as an assumption in DECISIONS.md.
