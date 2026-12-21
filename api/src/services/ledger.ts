import type pg from "pg";
import { entryDigest, genesisDigest } from "../lib/digest.js";
import { AppError } from "../lib/errors.js";
import { newId } from "../lib/ids.js";
import { istDay } from "../lib/time.js";

export type EntryType = "TOPUP" | "SPEND" | "REFUND";

export interface Entry {
  id: string;
  type: EntryType;
  amount: number;
  memo: string | null;
  refundOf: string | null;
  createdAt: string;
  day: string;
  seq: number;
  previousDigest: string;
  digest: string;
}

export interface EntryRow {
  id: string;
  type: EntryType;
  amount: string;
  memo: string | null;
  refund_of: string | null;
  created_at: Date;
  day: string;
  seq: number;
  previous_digest: string;
  digest: string;
}

/** `day` is selected as text (to_char) so the pg driver does not shift it into the server's time zone. */
export const ENTRY_COLUMNS =
  "id, type, amount, memo, refund_of, created_at, to_char(day, 'YYYY-MM-DD') AS day, seq, previous_digest, digest";

export function rowToEntry(r: EntryRow): Entry {
  return {
    id: r.id,
    type: r.type,
    amount: Number(r.amount),
    memo: r.memo,
    refundOf: r.refund_of,
    createdAt: r.created_at.toISOString(),
    day: r.day,
    seq: r.seq,
    previousDigest: r.previous_digest,
    digest: r.digest,
  };
}

export interface Outcome {
  status: number;
  body: unknown;
}

/** A domain refusal (409, 404). It is stored under the idempotency key like a success. */
export interface Refusal {
  status: number;
  code: string;
  detail: string;
}

export interface Draft {
  type: EntryType;
  amount: number;
  memo: string | null;
  refundOf: string | null;
}

export interface WriteInput {
  pool: pg.Pool;
  businessId: string;
  now: Date;
  key: string;
  endpoint: string;
  requestHash: string;
  draft: Draft;
  /** Runs inside the business lock; returns a refusal to reject the write. */
  check?: (client: pg.PoolClient) => Promise<Refusal | null>;
}

export async function getBalance(db: pg.Pool | pg.PoolClient, businessId: string): Promise<number> {
  const { rows } = await db.query<{ balance: string }>(
    `SELECT COALESCE(SUM(CASE type WHEN 'SPEND' THEN -amount ELSE amount END), 0) AS balance
       FROM ledger_entries WHERE business_id = $1`,
    [businessId],
  );
  return Number(rows[0]!.balance);
}

/**
 * The single write path for every money movement.
 *
 * One transaction:
 *   1. lock the business row, so writes for one business run one at a time
 *      (this is what stops overdrafts, duplicate keys, gaps in seq and forks in the chain)
 *   2. look up the idempotency key and replay or reject
 *   3. run the domain check (balance / refund limit)
 *   4. append the entry with the next seq and the previous digest
 *   5. store the response under the key, commit
 */
export async function writeEntry(input: WriteInput): Promise<Outcome> {
  const { pool, businessId, now, key, endpoint, draft } = input;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT id FROM businesses WHERE id = $1 FOR UPDATE", [businessId]);

    const seen = await client.query<{ endpoint: string; request_hash: string; status_code: number; response_body: unknown }>(
      "SELECT endpoint, request_hash, status_code, response_body FROM idempotency_keys WHERE business_id = $1 AND key = $2",
      [businessId, key],
    );
    const prior = seen.rows[0];
    if (prior) {
      await client.query("COMMIT");
      if (prior.endpoint !== endpoint || prior.request_hash !== input.requestHash) {
        throw new AppError(422, "IDEMPOTENCY_MISMATCH", "This Idempotency-Key was already used for a different request");
      }
      return { status: prior.status_code, body: prior.response_body };
    }

    let outcome: Outcome;
    const refusal = input.check ? await input.check(client) : null;
    if (refusal) {
      outcome = { status: refusal.status, body: { code: refusal.code, detail: refusal.detail } };
    } else {
      const day = istDay(now);
      const createdAt = now.toISOString();
      const last = await client.query<{ seq: number; digest: string }>(
        "SELECT seq, digest FROM ledger_entries WHERE business_id = $1 AND day = $2 ORDER BY seq DESC LIMIT 1",
        [businessId, day],
      );
      const prev = last.rows[0];
      const seq = prev ? prev.seq + 1 : 1;
      const previousDigest = prev ? prev.digest : genesisDigest(businessId, day);
      const id = newId("ent");
      const digest = entryDigest(previousDigest, { id, type: draft.type, amount: draft.amount, createdAt, businessId });
      await client.query(
        `INSERT INTO ledger_entries
           (id, business_id, type, amount, memo, refund_of, created_at, day, seq, previous_digest, digest)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
        [id, businessId, draft.type, draft.amount, draft.memo, draft.refundOf, createdAt, day, seq, previousDigest, digest],
      );
      const entry: Entry = {
        id, type: draft.type, amount: draft.amount, memo: draft.memo, refundOf: draft.refundOf,
        createdAt, day, seq, previousDigest, digest,
      };
      outcome = { status: 201, body: entry };
    }

    await client.query(
      `INSERT INTO idempotency_keys (business_id, key, endpoint, request_hash, status_code, response_body, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [businessId, key, endpoint, input.requestHash, outcome.status, JSON.stringify(outcome.body), now.toISOString()],
    );
    await client.query("COMMIT");
    return outcome;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}
