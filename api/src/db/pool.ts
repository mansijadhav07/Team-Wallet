import pg from "pg";

export function createPool(databaseUrl: string): pg.Pool {
  const needsSsl = /neon\.tech|sslmode=require/.test(databaseUrl);
  const pool = new pg.Pool({
    connectionString: databaseUrl,
    max: 10,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 20_000,
    ssl: needsSsl ? { rejectUnauthorized: false } : undefined,
  });
  // Hosted Postgres closes idle connections. Without this handler that event would crash the process.
  pool.on("error", (err) => console.error("idle database client error:", err.message));
  return pool;
}
