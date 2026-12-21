import pg from "pg";

export function createPool(databaseUrl: string): pg.Pool {
  const needsSsl = /neon\.tech|sslmode=require/.test(databaseUrl);
  return new pg.Pool({
    connectionString: databaseUrl,
    max: 10,
    ssl: needsSsl ? { rejectUnauthorized: false } : undefined,
  });
}
