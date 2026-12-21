import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { businessIdFromToken } from "./lib/jwt";
import { type ReactNode, createContext, useCallback, useContext, useMemo, useState } from "react";

const STORAGE_KEY = "tw_token";
const newSid = () => globalThis.crypto?.randomUUID?.() ?? String(Math.random());

interface Session {
  token: string | null;
  /** Read from the token; used only for receipts and the in-browser chain check. */
  businessId: string | null;
  /** Changes on every login/logout. It prefixes every query key and keys the whole UI tree. */
  sid: string;
  login(token: string): void;
  logout(): void;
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
  const [state, setState] = useState(() => ({ token: sessionStorage.getItem(STORAGE_KEY), sid: newSid() }));

  /**
   * Switching accounts: cancel in-flight requests and drop ALL cached data first, then change the
   * token and session id. The id re-keys the UI tree, so no component state survives either.
   */
  const swap = useCallback((token: string | null) => {
    void queryClient.cancelQueries();
    queryClient.clear();
    if (token) sessionStorage.setItem(STORAGE_KEY, token);
    else sessionStorage.removeItem(STORAGE_KEY);
    setState({ token, sid: newSid() });
  }, []);

  const value = useMemo<Session>(
    () => ({ ...state, businessId: businessIdFromToken(state.token), login: (t) => swap(t), logout: () => swap(null) }),
    [state, swap],
  );
  return (
    <Ctx.Provider value={value}>
      <QueryClientProvider client={queryClient}>{children(value)}</QueryClientProvider>
    </Ctx.Provider>
  );
}
