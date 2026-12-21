import type { FastifyInstance } from "fastify";
import { buildApp } from "../src/app.js";
import { loadConfig } from "../src/config.js";
import { createPool } from "../src/db/pool.js";

export async function makeApp() {
  const config = loadConfig();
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
