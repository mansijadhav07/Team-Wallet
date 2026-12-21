const BASE = (import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "");

export class ApiError extends Error {
  constructor(public readonly status: number, public readonly code: string, public readonly detail: string) {
    super(detail);
  }
}

export interface Entry {
  id: string;
  type: "TOPUP" | "SPEND" | "REFUND";
  amount: number;
  memo: string | null;
  refundOf: string | null;
  createdAt: string;
  day: string;
  seq: number;
  previousDigest: string;
  digest: string;
}

export interface VerifyResult {
  day: string;
  ok: boolean;
  count: number;
  lastDigest: string;
  firstBadEntryId: string | null;
}

interface Options {
  method?: "GET" | "POST";
  token?: string | null;
  body?: unknown;
  idempotencyKey?: string;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Network failures (no response at all) are retried with the SAME Idempotency-Key, so a retry is
 * safe even if the first attempt reached the server. HTTP errors are never retried.
 */
export async function request<T>(path: string, opts: Options = {}): Promise<T> {
  const headers: Record<string, string> = {};
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  if (opts.body !== undefined) headers["Content-Type"] = "application/json";
  if (opts.idempotencyKey) headers["Idempotency-Key"] = opts.idempotencyKey;

  let res: Response | undefined;
  for (let attempt = 0; attempt < 3 && !res; attempt++) {
    try {
      res = await fetch(`${BASE}${path}`, {
        method: opts.method ?? "GET",
        headers,
        body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      });
    } catch (err) {
      if (attempt === 2) throw err;
      await sleep(400 * (attempt + 1));
    }
  }
  const text = await res!.text();
  let data: unknown = null;
  try { data = text ? JSON.parse(text) : null; } catch { /* not JSON */ }
  if (!res!.ok) {
    const e = (data ?? {}) as { code?: string; detail?: string };
    throw new ApiError(res!.status, e.code ?? "INTERNAL", e.detail ?? `Request failed (${res!.status})`);
  }
  return data as T;
}
