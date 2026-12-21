// Environment-driven config. Secrets come from the host's env vars, never the repo.
export interface Config {
  databaseUrl: string;
  jwtSecret: string;
  port: number;
  corsOrigin: string;
  /** Where the web app lives; reset links point here. */
  appUrl: string;
  resendApiKey: string | null;
  mailFrom: string;
  /** Development only: return the reset link in the response and log it. Never enable in production. */
  resetDebugLink: boolean;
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
    appUrl: (env.APP_URL ?? (env.CORS_ORIGIN && env.CORS_ORIGIN !== "*" ? env.CORS_ORIGIN.split(",")[0]! : "http://localhost:5173")).replace(/\/$/, ""),
    resendApiKey: env.RESEND_API_KEY || null,
    mailFrom: env.MAIL_FROM ?? "Team Wallet <onboarding@resend.dev>",
    resetDebugLink: env.RESET_DEBUG_LINK === "true",
  };
}
