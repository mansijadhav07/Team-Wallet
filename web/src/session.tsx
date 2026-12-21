import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { businessIdFromToken } from "./lib/jwt";
import { type ReactNode, createContext, useCallback, useContext, useMemo, useState } from "react";

const STORAGE_KEY = "tw_token";
const newSid = () => globalThis.crypto?.randomUUID?.() ?? String(Math.random());

interface Session {
  token: string | null;
  /** Read from the token; used only for receipts and the in-browser chain check. */
  businessId: string | null;
  /** Why the user was signed out, such as an expired session. Shown on the login screen. */
  notice: string | null;
  /** Changes on every login/logout. It prefixes every query key and keys the whole UI tree. */
  sid: string;
  login(token: string): void;
  logout(): void;
  /** Signs out because the server no longer accepts the token. */
  expire(): void;
  /** Swaps in a fresh token for the same user (after a password change) without resetting the UI. */
  replaceToken(token: string): void;
}

const Ctx = createContext<Session | null>(null);
export const useSession = () => {
  const s = useContext(Ctx);
  if (!s) throw new Error("useSession outside provider");
  return s;
};

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false, staleTime: 0 } },
});

export function SessionProvider({ children }: { children: (s: Session) => ReactNode }) {
  const [state, setState] = useState<{ token: string | null; sid: string; notice: string | null }>(() => ({ token: sessionStorage.getItem(STORAGE_KEY), sid: newSid(), notice: null }));

  /**
   * Switching accounts: cancel in-flight requests and drop ALL cached data first, then change the
   * token and session id. The id re-keys the UI tree, so no component state survives either.
   */
  const swap = useCallback((token: string | null, notice: string | null = null) => {
    void queryClient.cancelQueries();
    queryClient.clear();
    if (token) sessionStorage.setItem(STORAGE_KEY, token);
    else sessionStorage.removeItem(STORAGE_KEY);
    setState({ token, sid: newSid(), notice });
  }, []);

  const replaceToken = useCallback((token: string) => {
    sessionStorage.setItem(STORAGE_KEY, token);
    setState((s) => ({ ...s, token }));
  }, []);

  const value = useMemo<Session>(
    () => ({ ...state, businessId: businessIdFromToken(state.token), login: (t) => swap(t), logout: () => swap(null), expire: () => swap(null, "Your session ended. Please log in again."), replaceToken }),
    [state, swap, replaceToken],
  );
  return (
    <Ctx.Provider value={value}>
      <QueryClientProvider client={queryClient}>{children(value)}</QueryClientProvider>
    </Ctx.Provider>
  );
}
