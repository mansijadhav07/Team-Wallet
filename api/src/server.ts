import { buildApp } from "./app.js";
import { loadConfig } from "./config.js";
import { migrate } from "./db/migrate.js";
import { createPool } from "./db/pool.js";

const config = loadConfig();
const pool = createPool(config.databaseUrl);
// Migrations run on boot so a fresh deploy needs no manual step.
await migrate(pool);
const app = await buildApp({ config, pool, logger: true });
await app.listen({ port: config.port, host: "0.0.0.0" });
