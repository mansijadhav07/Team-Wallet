import type { FastifyInstance } from "fastify";
import { buildApp } from "../src/app.js";
import { loadConfig } from "../src/config.js";
import { createPool } from "../src/db/pool.js";

export async function makeApp(over: Partial<ReturnType<typeof loadConfig>> = {}) {
  const config = { ...loadConfig(), resetDebugLink: true, ...over };
  const pool = createPool(config.databaseUrl);
  const app = await buildApp({ config, pool });
  return { app, pool, close: async () => { await app.close(); await pool.end(); } };
}

let n = 0;
export const uniqueEmail = () => `user${Date.now()}_${n++}@example.com`;

export async function signup(app: FastifyInstance, over: Record<string, unknown> = {}) {
  const res = await app.inject({
    method: "POST",
    url: "/api/signup",
    payload: { businessName: "Test Biz", email: uniqueEmail(), password: "password123", ...over },
  });
  return { res, body: res.json() as Record<string, string> };
}

let k = 0;
export const newKey = () => `k-${Date.now()}-${k++}-${Math.random().toString(36).slice(2, 8)}`;

export interface PostOpts {
  token: string;
  url: string;
  body?: unknown;
  key?: string | null; // null = omit the header
  clock?: string;
}

export function post(app: FastifyInstance, o: PostOpts) {
  const headers: Record<string, string> = { authorization: `Bearer ${o.token}` };
  if (o.key !== null) headers["idempotency-key"] = o.key ?? newKey();
  if (o.clock) headers["x-clock"] = o.clock;
  return app.inject({ method: "POST", url: o.url, headers, payload: o.body as object });
}

export const get = (app: FastifyInstance, token: string, url: string, headers: Record<string, string> = {}) =>
  app.inject({ method: "GET", url, headers: { authorization: `Bearer ${token}`, ...headers } });

export const topup = (app: FastifyInstance, token: string, amount: number, extra: Partial<PostOpts> = {}) =>
  post(app, { token, url: "/api/topups", body: { amount }, ...extra });
export const spend = (app: FastifyInstance, token: string, amount: number, extra: Partial<PostOpts> & { memo?: string } = {}) =>
  post(app, { token, url: "/api/spends", body: { amount, ...(extra.memo !== undefined ? { memo: extra.memo } : {}) }, ...extra });
export const refund = (app: FastifyInstance, token: string, spendId: string, amount: number, extra: Partial<PostOpts> = {}) =>
  post(app, { token, url: `/api/spends/${spendId}/refunds`, body: { amount }, ...extra });

export async function newBusiness(app: FastifyInstance) {
  const { body } = await signup(app);
  return { token: body.token!, businessId: body.businessId! };
}
export const balanceOf = async (app: FastifyInstance, token: string) => (await get(app, token, "/api/wallet")).json().balance as number;
