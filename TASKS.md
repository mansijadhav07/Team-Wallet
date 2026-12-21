# TASKS

Legend: [x] done, [ ] pending, [~] in progress. Update with every commit.

## M0: Docs and scaffolding
- [x] Phase 1 plan approved
- [x] CLAUDE.md, README.md, DECISIONS.md, TASKS.md, docs/*
- [x] Scaffold `api/` (TS, Fastify, Vitest, docker-compose for Postgres on host port 5433)

## M1: Foundations
- [x] Migrations (businesses, users, ledger_entries + triggers, idempotency_keys)
- [x] `lib/digest.ts`, `lib/time.ts` + unit tests incl. spec worked example
- [x] `AppError` + global error handler, auth (JWT)
- [x] `/health`, `/api/signup`, `/api/login` (19 tests passing)

## M2: Money
- [x] `/api/wallet`
- [x] Ledger service: lock, seq, chain, insert
- [x] Idempotency (header validation, mismatch, replay)
- [x] `/api/topups`, `/api/spends`, `/api/spends/:id/refunds`
- [x] Concurrency tests (overdraft, same-key race, no chain fork, concurrent refunds), 57 tests passing

## M3: Read APIs and integrity
- [x] `/api/entries/:id`, `/api/ledger`, `/api/ledger/verify`
- [x] Tamper tests (changed field, deleted entry, swapped order), pure and against the DB
- [x] Tenant isolation tests (92 tests passing)

## M4: Frontend
- [x] Auth screens, wallet screen, ledger screen, refunds
- [x] One-action-one-idempotency-key, clean switching on logout
- [x] Error messages, a11y, 360px layout (10 browser e2e checks + 10 unit tests passing)

## M4b: Design, devices, SEO
- [x] Flat redesign, standard control sizes, no em dashes anywhere
- [x] iOS: 16px inputs and 44px targets on touch, safe-area insets, apple meta tags and icons
- [x] Responsive checks on 11 device profiles (320 to 2560 px)
- [x] Technical SEO: meta, canonical, hreflang, Open Graph, JSON-LD, robots.txt, sitemap.xml, manifest, headers
- [x] Location SEO: en-IN, geo.region IN, areaServed India, INR and IST copy

## M4c: UI rebuild (requested)
- [x] Tailwind v4 + shadcn/ui, motion, lucide, sonner, recharts chart, Inter font
- [x] Animated balance, dashboard summary, day chart, refund dialog, toasts, skeleton loaders
- [x] All browser checks green on the new UI (10 flows, 11 device profiles)

## M4d: Distinctive features (requested)
- [x] Verify it yourself: in-browser SHA-256 chain check, compared with the server, plus a local tamper demo
- [x] Proof receipts (copy text, download JSON, digest recomputed on open)
- [x] Rupee smart input: amount in words (lakh/crore), quick amounts, balance-after preview
- [x] CSV export and printable statement
- [x] 41 web unit tests, 16 browser flow checks, 11-device responsive check including the new panels

## M4e: Account basics (requested)
- [x] Show/hide password, Caps Lock warning, strength hint
- [x] Forgot and reset password (hashed single-use 30 minute links, mailer, dev link flag)
- [x] Change password, Account page, `GET /api/me`, sessions revoked on password change
- [x] Login lockout, session-ended message, offline banner, error boundary
- [x] 23 new API tests, 7 new black-box checks, 4 new unit tests, 11 browser checks, device check extended

## M5: Ship
- [x] Compliance audit against docs/REQUIREMENTS.md (see docs/COMPLIANCE.md)
- [x] Full test run (102 API, 10 web unit, e2e and responsive browser checks)
- [ ] **Ask user**: push to GitHub, deploy API/web/DB
- [ ] Live smoke test, README URLs, final DECISIONS.md
- [ ] Submission email (user sends): API URL, web URL, repo URL, final SHA


