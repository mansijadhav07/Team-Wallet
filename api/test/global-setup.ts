import { migrate } from "../src/db/migrate.js";
import { createPool } from "../src/db/pool.js";

export default async function setup() {
  const pool = createPool(process.env.DATABASE_URL ?? "postgres://wallet:wallet@localhost:5433/wallet");
  await migrate(pool);
  await pool.end();
}
