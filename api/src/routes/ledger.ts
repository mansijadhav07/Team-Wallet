import type { FastifyInstance, FastifyRequest } from "fastify";
import type pg from "pg";
import { requireAuth } from "../lib/auth.js";
import { type ChainEntry, verifyChain } from "../lib/digest.js";
import { notFound, validation } from "../lib/errors.js";
import { isValidDay, istDay, nowFor } from "../lib/time.js";
import { ENTRY_COLUMNS, type EntryRow, rowToEntry } from "../services/ledger.js";

/** `?day=YYYY-MM-DD`, defaulting to today in IST (X-Clock is honoured so tests can control "today"). */
function dayFrom(req: FastifyRequest): string {
  const raw = (req.query as Record<string, unknown>).day;
  if (raw === undefined) return istDay(nowFor(req.headers));
  if (typeof raw !== "string" || !isValidDay(raw)) throw validation("day must be a valid date in YYYY-MM-DD format");
  return raw;
}

export function ledgerRoutes(app: FastifyInstance, deps: { pool: pg.Pool; jwtSecret: string }) {
  const { pool } = deps;
  const auth = { onRequest: requireAuth(deps.jwtSecret, deps.pool) };

  const dayEntries = async (businessId: string, day: string) =>
    (
      await pool.query<EntryRow>(
        `SELECT ${ENTRY_COLUMNS} FROM ledger_entries WHERE business_id = $1 AND day = $2 ORDER BY seq ASC`,
        [businessId, day],
      )
    ).rows.map(rowToEntry);

  // The business filter makes another business's entry indistinguishable from a missing one.
  app.get<{ Params: { id: string } }>("/api/entries/:id", auth, async (req) => {
    const { rows } = await pool.query<EntryRow>(
      `SELECT ${ENTRY_COLUMNS} FROM ledger_entries WHERE id = $1 AND business_id = $2`,
      [req.params.id, req.auth.businessId],
    );
    if (!rows[0]) throw notFound("Entry not found");
    return rowToEntry(rows[0]);
  });

  app.get("/api/ledger", auth, async (req) => {
    const day = dayFrom(req);
    return { day, entries: await dayEntries(req.auth.businessId, day) };
  });

  app.get("/api/ledger/verify", auth, async (req) => {
    const day = dayFrom(req);
    const businessId = req.auth.businessId;
    const entries = await dayEntries(businessId, day);
    const chain: ChainEntry[] = entries.map((e) => ({ ...e, businessId }));
    return { day, ...verifyChain(businessId, day, chain) };
  });
}
