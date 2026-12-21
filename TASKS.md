# TASKS

Legend: [x] done, [ ] pending, [~] in progress. Update with every commit.

## M0 — Docs and scaffolding
- [x] Phase 1 plan approved
- [x] CLAUDE.md, README.md, DECISIONS.md, TASKS.md, docs/*
- [x] Scaffold `api/` (TS, Fastify, Vitest, docker-compose for Postgres on host port 5433)

## M1 — Foundations
- [x] Migrations (businesses, users, ledger_entries + triggers, idempotency_keys)
- [x] `lib/digest.ts`, `lib/time.ts` + unit tests incl. spec worked example
- [x] `AppError` + global error handler, auth (JWT)
- [x] `/health`, `/api/signup`, `/api/login` (19 tests passing)

## M2 — Money
- [x] `/api/wallet`
- [x] Ledger service: lock, seq, chain, insert
- [x] Idempotency (header validation, mismatch, replay)
- [x] `/api/topups`, `/api/spends`, `/api/spends/:id/refunds`
- [x] Concurrency tests (overdraft, same-key race, no chain fork, concurrent refunds) — 57 tests passing

## M3 — Read APIs and integrity
- [x] `/api/entries/:id`, `/api/ledger`, `/api/ledger/verify`
- [x] Tamper tests (changed field, deleted entry, swapped order) — pure and against the DB
- [x] Tenant isolation tests (92 tests passing)

## M4 — Frontend
- [x] Auth screens, wallet screen, ledger screen, refunds
- [x] One-action-one-idempotency-key, clean switching on logout
- [x] Error messages, a11y, 360px layout (10 browser e2e checks + 10 unit tests passing)

## M5 — Ship
- [ ] Compliance audit against docs/REQUIREMENTS.md
- [ ] Full test run
- [ ] **Ask user**: push to GitHub, deploy API/web/DB
- [ ] Live smoke test, README URLs, final DECISIONS.md
- [ ] Submission email (user sends): API URL, web URL, repo URL, final SHA


