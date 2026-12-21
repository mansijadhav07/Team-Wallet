// Environment-driven config. Secrets come from the host's env vars, never the repo.
export interface Config {
  databaseUrl: string;
  jwtSecret: string;
  port: number;
  corsOrigin: string;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const databaseUrl = env.DATABASE_URL;
  const jwtSecret = env.JWT_SECRET;
  if (!databaseUrl) throw new Error("DATABASE_URL is required");
  if (!jwtSecret || jwtSecret.length < 16) throw new Error("JWT_SECRET is required (min 16 chars)");
  return {
    databaseUrl,
    jwtSecret,
    port: Number(env.PORT ?? 3000),
    corsOrigin: env.CORS_ORIGIN ?? "*",
  };
}
