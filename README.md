# Team Wallet

Multi-tenant prepaid wallet with an append-only, digest-chained ledger. Built for the Legatio full-stack intern assessment.

- API: `api/` (Node + TypeScript + Fastify + PostgreSQL)
- Web: `web/` (React + Vite + TypeScript)
- Docs: `docs/REQUIREMENTS.md`, `docs/ARCHITECTURE.md`, `docs/TEST_PLAN.md`, `DECISIONS.md`, `TASKS.md`

## Deployed URLs
- API: https://team-wallet-api.onrender.com (health check: `/health`)
- Web: https://teamwallet.formos.online (also reachable at https://team-wallet-three.vercel.app)

The API runs on Render's free tier, which sleeps after 15 minutes without traffic. The first request after a pause can take up to a minute while it wakes up; after that it answers normally. Database: Neon Postgres.

## Run locally
Requires Node >= 22 and Docker (Docker Desktop must be running).
```bash
# 1. database (Postgres on localhost:5433)
docker compose up -d db

# 2. API on http://localhost:3000 (migrations run automatically on start)
cd api
cp .env.example .env        # then set JWT_SECRET to any long random string
npm install
npm run dev

# 3. web app on http://localhost:5173 (in a second terminal; it proxies /api to the API)
cd web
npm install
npm run dev
```
Open http://localhost:5173 .

## Tests
```bash
docker compose up -d db
cd api && npm test            # 102 API tests against a real Postgres (concurrency, idempotency, tamper, tenancy)
cd web && npm test            # unit tests: money formatting, IST days, idempotency-key guard
```
Independent black-box check (Python, standard library only, written from the assessment text; start the API first):
```bash
python3 api/test/blackbox_grader.py     # 103 checks against http://localhost:3000
```
Browser end-to-end checks (double-click, lost-reply retry, clean switching, 360 px, keyboard) drive a real Chrome:
```bash
# terminal 1: cd api && DATABASE_URL=postgres://wallet:wallet@localhost:5433/wallet JWT_SECRET=dev-secret-dev-secret-1234 npm run dev
# terminal 2: cd web && npm run dev
# terminal 3: cd web && npm run e2e:account         # show/hide, forgot/reset, change password, lockout
#             cd web && npm run e2e              # functional flows
#             cd web && npm run e2e:responsive   # 11 device sizes, iOS checks, screenshots in web/e2e/shots
# set CHROME_PATH if Chrome is not at the macOS default
```

## Environment variables (set in the host, never committed)
`DATABASE_URL`, `JWT_SECRET`, `PORT`, `CORS_ORIGIN` (api); `VITE_API_URL`, `VITE_SITE_URL` (web).
For password reset emails (api): `APP_URL` (the web address the link points to; defaults to `CORS_ORIGIN`), `RESEND_API_KEY` and `MAIL_FROM` (to actually send mail; without a key nothing is sent). `RESET_DEBUG_LINK=true` is for local development only: it returns the reset link in the API response and prints it in the log. Never set it in production.
`VITE_SITE_URL` is the public web address (for example `https://team-wallet.vercel.app`). It fills the canonical, hreflang and social URLs and generates `sitemap.xml`; if it is unset those tags are left out.

## Account features
Show/hide password with a Caps Lock warning, a password strength hint, forgot and reset password by emailed link (single use, 30 minutes, stored only as a hash), change password, an Account page, automatic sign-out with a message when a session ends or the password is changed on another device, a lockout after 10 wrong passwords for 15 minutes, an offline banner, and an error screen instead of a blank page. These are extensions of the brief; the graded endpoints are unchanged. See DECISIONS.md.

To try password reset locally, keep `RESET_DEBUG_LINK=true` in `api/.env`: after "Send reset link" the page shows an "Open the reset link" link in place of an email.

## How overdrafts are prevented
Every money write runs in one DB transaction that first locks the business row (`SELECT … FOR UPDATE`). Writes for one business therefore run one at a time: the balance is computed from the ledger *after* acquiring the lock, so two simultaneous spends can never both see the same old balance. Unique constraints on `(business_id, day, seq)` and `(business_id, day, previous_digest)` back this up and make a chain fork impossible.

## How retries are handled
Money writes require an `Idempotency-Key`. Inside the same locked transaction we look up `(business_id, key)`. Same endpoint and body hash -> the stored response is returned and nothing is written; otherwise `422 IDEMPOTENCY_MISMATCH`. The response is stored in the same transaction as the entry, so they cannot disagree. The web app creates one key per user action and reuses it on retries.

## Status
See `TASKS.md`.
