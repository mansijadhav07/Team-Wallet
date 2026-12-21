# TASKS

Legend: [x] done, [ ] pending, [~] in progress. Update with every commit.

## M0 — Docs and scaffolding
- [x] Phase 1 plan approved
- [x] CLAUDE.md, README.md, DECISIONS.md, TASKS.md, docs/*
- [ ] Scaffold `api/` (TS, Fastify, Vitest, docker-compose for Postgres)

## M1 — Foundations
- [ ] Migrations (businesses, users, ledger_entries + triggers, idempotency_keys)
- [ ] `lib/digest.ts`, `lib/time.ts` + unit tests incl. spec worked example
- [ ] `AppError` + global error handler, auth plugin (JWT)
- [ ] `/health`, `/api/signup`, `/api/login`

## M2 — Money
- [ ] `/api/wallet`
- [ ] Ledger service: lock, seq, chain, insert
- [ ] Idempotency (header validation, mismatch, replay)
- [ ] `/api/topups`, `/api/spends`, `/api/spends/:id/refunds`
- [ ] Concurrency tests (overdraft, same-key race, no chain fork)

## M3 — Read APIs and integrity
- [ ] `/api/entries/:id`, `/api/ledger`, `/api/ledger/verify`
- [ ] Tamper tests (changed field, deleted entry, swapped order)
- [ ] Tenant isolation tests

## M4 — Frontend
- [ ] Auth screens, wallet screen, ledger screen, refunds
- [ ] One-action-one-idempotency-key, clean switching on logout
- [ ] Error messages, a11y, 360px layout

## M5 — Ship
- [ ] Compliance audit against docs/REQUIREMENTS.md
- [ ] Full test run
- [ ] **Ask user**: push to GitHub, deploy API/web/DB
- [ ] Live smoke test, README URLs, final DECISIONS.md
- [ ] Submission email (user sends): API URL, web URL, repo URL, final SHA

## Open questions for assessors (email om@legatio.co; defaults in DECISIONS.md)
- [ ] Refund limit cumulative vs per-refund
- [ ] Replay of stored 404/409 responses
- [ ] `amount: 100.0` handling
- [ ] X-Clock on GET /api/ledger
- [ ] Validation order
