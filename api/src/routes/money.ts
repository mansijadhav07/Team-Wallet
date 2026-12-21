import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type pg from "pg";
import { z } from "zod";
import { requireAuth } from "../lib/auth.js";
import { validation } from "../lib/errors.js";
import { readIdempotencyKey, requestHash } from "../lib/idempotency.js";
import { nowFor } from "../lib/time.js";
import { type Draft, type Refusal, getBalance, writeEntry } from "../services/ledger.js";

export const MAX_AMOUNT = 10_000_000;

// Only a real JSON integer in range counts: strings, floats, booleans and null are rejected.
const amount = z.number().int().min(1).max(MAX_AMOUNT);
const amountBody = z.object({ amount });
// "Characters" means what a person sees as characters (code points), so an emoji counts once.
const memo = z.string().refine((s) => Array.from(s).length <= 140, "must be at most 140 characters");
const spendBody = z.object({ amount, memo: memo.nullable().optional() });

function parse<T>(schema: z.ZodType<T>, body: unknown): T {
  const r = schema.safeParse(body);
  if (!r.success) {
    const first = r.error.issues[0];
    throw validation(`${first?.path.join(".") || "body"}: ${first?.message ?? "invalid"}`);
  }
  return r.data;
}

export function moneyRoutes(app: FastifyInstance, deps: { pool: pg.Pool; jwtSecret: string }) {
  const { pool } = deps;
  const auth = { onRequest: requireAuth(deps.jwtSecret, deps.pool) };

  app.get("/api/wallet", auth, async (req) => ({ balance: await getBalance(pool, req.auth.businessId) }));

  /** Shared shape of the three money writes: validate (400) -> write path (lock, idempotency, domain, append). */
  async function write(
    req: FastifyRequest,
    reply: FastifyReply,
    opts: { endpoint: string; hashBody: Record<string, string | number | null>; draft: Draft; check?: (c: pg.PoolClient) => Promise<Refusal | null> },
  ) {
    const outcome = await writeEntry({
      pool,
      businessId: req.auth.businessId,
      now: req.clock,
      key: req.idemKey,
      endpoint: opts.endpoint,
      requestHash: requestHash(opts.hashBody),
      draft: opts.draft,
      check: opts.check,
    });
    return reply.status(outcome.status).send(outcome.body);
  }

  // Header checks that every money write shares (run after auth, before the body is validated).
  const writeHeaders = async (req: FastifyRequest) => {
    req.idemKey = readIdempotencyKey(req.headers);
    req.clock = nowFor(req.headers);
  };

  app.post("/api/topups", { ...auth, preValidation: writeHeaders }, async (req, reply) => {
    const { amount } = parse(amountBody, req.body);
    return write(req, reply, {
      endpoint: "POST /api/topups",
      hashBody: { amount },
      draft: { type: "TOPUP", amount, memo: null, refundOf: null },
    });
  });

  app.post("/api/spends", { ...auth, preValidation: writeHeaders }, async (req, reply) => {
    const { amount, memo } = parse(spendBody, req.body);
    const businessId = req.auth.businessId;
    return write(req, reply, {
      endpoint: "POST /api/spends",
      hashBody: { amount, memo: memo ?? null },
      draft: { type: "SPEND", amount, memo: memo ?? null, refundOf: null },
      check: async (client) =>
        (await getBalance(client, businessId)) < amount
          ? { status: 409, code: "INSUFFICIENT_FUNDS", detail: "Balance is too low for this spend" }
          : null,
    });
  });

  app.post<{ Params: { id: string } }>("/api/spends/:id/refunds", { ...auth, preValidation: writeHeaders }, async (req, reply) => {
    const { amount } = parse(amountBody, req.body);
    const spendId = req.params.id;
    const businessId = req.auth.businessId;
    return write(req, reply, {
      endpoint: `POST /api/spends/${spendId}/refunds`,
      hashBody: { amount },
      draft: { type: "REFUND", amount, memo: null, refundOf: spendId },
      check: async (client) => {
        // Only a SPEND of this business can be refunded; anything else looks like it does not exist.
        const spend = await client.query<{ amount: string }>(
          "SELECT amount FROM ledger_entries WHERE id = $1 AND business_id = $2 AND type = 'SPEND'",
          [spendId, businessId],
        );
        if (!spend.rows[0]) return { status: 404, code: "NOT_FOUND", detail: "Spend not found" };
        const refunded = await client.query<{ total: string }>(
          "SELECT COALESCE(SUM(amount), 0) AS total FROM ledger_entries WHERE business_id = $1 AND refund_of = $2",
          [businessId, spendId],
        );
        if (Number(refunded.rows[0]!.total) + amount > Number(spend.rows[0].amount)) {
          return { status: 409, code: "REFUND_EXCEEDS_SPEND", detail: "Refund is larger than the amount of the spend still refundable" };
        }
        return null;
      },
    });
  });
}
