const TOKEN = /^[A-Za-z0-9_-]{20,200}$/;

/** The reset token from a URL query string such as "?reset=abc", or null if absent or malformed. */
export function parseResetToken(search: string): string | null {
  const v = new URLSearchParams(search).get("reset");
  return v && TOKEN.test(v) ? v : null;
}

/** The same URL without the reset parameter, so the token does not stay in history or get shared. */
export function withoutResetParam(href: string): string {
  const u = new URL(href);
  u.searchParams.delete("reset");
  return u.pathname + (u.search || "") + u.hash;
}

let captured: { token: string | null } | undefined;

/**
 * Reads the token once, then removes it from the address bar. The value is remembered because React
 * may run an initializer twice in development, and the second run must still see the token.
 */
export function takeResetToken(): string | null {
  if (!captured) {
    captured = { token: parseResetToken(window.location.search) };
    if (new URLSearchParams(window.location.search).has("reset")) {
      window.history.replaceState(null, "", withoutResetParam(window.location.href));
    }
  }
  return captured.token;
}
