/** Reads the business id from our own login token. Read-only: the server is what trusts the token. */
export function businessIdFromToken(token: string | null): string | null {
  if (!token) return null;
  try {
    const part = token.split(".")[1];
    if (!part) return null;
    const json = atob(part.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(part.length / 4) * 4, "="));
    const biz = (JSON.parse(json) as { biz?: unknown }).biz;
    return typeof biz === "string" ? biz : null;
  } catch {
    return null;
  }
}
