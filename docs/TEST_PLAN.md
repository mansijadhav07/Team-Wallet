# Test plan

Tests run with Vitest against a real Postgres (docker compose). Command: `npm test` in `api/`.

## Unit
- digest: spec worked example (genesis + entry digest) matches exactly.
- time: IST day boundaries (18:29:59.999Z -> same day, 18:30:00.000Z -> next day), ms truncation, invalid X-Clock.
- verifyChain tamper tests: changed amount/type/createdAt -> first bad id; deleted middle entry -> bad id at successor; swapped order -> bad id; untouched chain -> ok.

## Integration (API)
Auth: signup validation (short password, bad email, missing name), EMAIL_TAKEN (case-insensitive), login same error for unknown/wrong, 401 on missing/invalid token.
Money: amount validation (0, -1, 1.5, "100", 10000001, null, missing), memo > 140, balance math, INSUFFICIENT_FUNDS exactly at boundary, refund partial/full/cumulative, REFUND_EXCEEDS_SPEND, refunding TOPUP/REFUND/unknown -> 404.
Idempotency: missing/empty/65-char key -> 400; replay returns same status+entry and writes nothing; different body/endpoint -> 422; two businesses same key independent; replay of stored 409.
Concurrency: N parallel spends vs balance for k -> exactly k succeed, balance >= 0; same key sent 20x in parallel -> one entry; parallel writes yield seq 1..n and no duplicate previousDigest.
Tenancy: business B reading A's entry / refunding A's spend -> 404 identical to nonexistent; ledger lists only own.
Ledger: day default IST, X-Clock day assignment, ordering, seq per day restarts at 1, verify ok/lastDigest/genesis on empty day, invalid day format -> 400.
Immutability: UPDATE/DELETE on ledger_entries raises via trigger.
Integration tamper: disable trigger in test, mutate/delete/swap rows, verify endpoint reports firstBadEntryId.

## Frontend (manual checklist)
Signup/login/logout; Indian formatting; spend double-click -> one entry; offline-retry -> one entry; refund error shown; log out/in as other business shows nothing old; keyboard-only flow; 360 px width; IST times; Verified/Broken display.

## Acceptance
All automated tests pass; compliance audit against docs/REQUIREMENTS.md complete; live smoke test passes against deployed URLs.

## Browser checks (automated, `web/e2e/`)
- `e2e.mjs`: signup, keyboard-only top-up, Indian formatting, double-click Pay sends one request, lost reply then retry reuses the key, plain-words errors, ledger Verified and IST, refund refusal and success, clean switching (every DOM change after logout inspected), labelled inputs.
- `responsive.mjs`: 11 device profiles from 320 px to 2560 px (iPhone SE, Android, iPhone 14 and Pro Max, iPhone landscape, iPad portrait and Pro, laptop, desktop, Full HD, ultrawide). Asserts no horizontal overflow on login, wallet and ledger (with a refund form open), inputs 16px or larger and buttons 44px or taller on touch devices (stops iOS zoom on focus), compact controls (36px) on desktop, `lang="en-IN"`, and `noindex` on logged-in screens.

## Added features (front end only)
- Unit (`web/src/lib/lib.test.ts`, 41 tests): the worked example digests in the browser implementation, JS SHA-256 fallback equals Web Crypto (including multi-block and non-ASCII), tamper cases (changed field, removed entry, swapped order, removed last entry is undetectable), amount in words, CSV escaping and formula neutralising, token parsing, receipt text.
- Browser (`e2e.mjs`): verify panel agrees with the server, tamper demo, receipt digest check, CSV download contents, print stylesheet hides app chrome, amount in words, quick amounts, balance-after preview and the over-balance warning.
- Devices (`responsive.mjs`): the verify panel, tamper demo and receipt dialog at 320 to 2560 px; tap targets of toggles and selects on touch devices.
- Black-box (`api/test/blackbox_grader.py`): 103 API checks written from the PDF alone.

## Account features
- API (`api/test/account.test.ts`, `limiter.test.ts`): `/api/me`; forgot password answers identically for known and unknown emails and hides the link when debug is off; only a hash is stored; 3 links an hour; reset works once, expired and made-up tokens refused, short password does not spend the link, other open links are spent; sessions from before a reset or change are refused and the fresh token works; wrong current password; lockout after 10 failures for login and change-password, not for other emails, reset on success, unknown emails counted.
- Browser (`web/e2e/account.mjs`): show/hide, strength, 8-character rule, account tab, change password, another device signed out with a message, old and new password after the change, forgot password for unknown and real emails, full reset round trip with the token removed from the URL, used link refused, offline banner, lockout message.
- Devices (`responsive.mjs`): the forgot, signup (strength bar and shown password), reset and Account screens at 320 to 2560 px, with tap targets and 16px inputs on touch.
- Black-box (`blackbox_grader.py`, section I): the new endpoints, plus the original 103 checks of the graded contract.
