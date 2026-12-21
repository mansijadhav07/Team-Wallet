import cors from "@fastify/cors";
import Fastify, { type FastifyInstance } from "fastify";
import type pg from "pg";
import type { Config } from "./config.js";
import { AppError, errorHandler } from "./lib/errors.js";
import { createMailer } from "./lib/mailer.js";
import { FailureLimiter } from "./lib/rateLimit.js";
import { accountRoutes } from "./routes/account.js";
import { authRoutes } from "./routes/auth.js";
import { ledgerRoutes } from "./routes/ledger.js";
import { moneyRoutes } from "./routes/money.js";

export interface AppDeps {
  config: Config;
  pool: pg.Pool;
  logger?: boolean;
}

export async function buildApp({ config, pool, logger = false }: AppDeps): Promise<FastifyInstance> {
  const app = Fastify({ logger, bodyLimit: 64 * 1024 });
  await app.register(cors, { origin: config.corsOrigin === "*" ? true : config.corsOrigin.split(",") });
  app.setErrorHandler(errorHandler);
  app.setNotFoundHandler((_req, reply) => reply.status(404).send({ code: "NOT_FOUND", detail: "Route not found" }));

  app.get("/health", async () => ({ ok: true }));
  const FIFTEEN_MIN = 15 * 60 * 1000;
  const loginLimiter = new FailureLimiter(10, FIFTEEN_MIN);
  authRoutes(app, { pool, jwtSecret: config.jwtSecret, loginLimiter });
  accountRoutes(app, { pool, config, mailer: createMailer(config, app.log), limiter: new FailureLimiter(10, FIFTEEN_MIN) });
  moneyRoutes(app, { pool, jwtSecret: config.jwtSecret });
  ledgerRoutes(app, { pool, jwtSecret: config.jwtSecret });

  return app;
}

export { AppError };
