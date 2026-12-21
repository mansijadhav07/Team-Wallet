import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { type Entry, type VerifyResult, request } from "./api";
import { useSession } from "./session";

/** If any call says the token is no longer valid, end the session (clears all cached data). */
function useLogoutOnExpiry(...errors: unknown[]) {
  const { expire } = useSession();
  const expired = errors.some((e) => (e as { code?: string } | null)?.code === "UNAUTHENTICATED");
  useEffect(() => { if (expired) expire(); }, [expired, expire]);
}

export interface Me { userId: string; businessId: string; businessName: string; email: string }

export function useMe() {
  const { token, sid } = useSession();
  const q = useQuery({ queryKey: [sid, "me"], queryFn: () => request<Me>("/api/me", { token }) });
  useLogoutOnExpiry(q.error);
  return q;
}

export function useWallet() {
  const { token, sid } = useSession();
  const q = useQuery({ queryKey: [sid, "wallet"], queryFn: () => request<{ balance: number }>("/api/wallet", { token }) });
  useLogoutOnExpiry(q.error);
  return q;
}

export function useDayLedger(day: string) {
  const { token, sid } = useSession();
  const q = useQuery({
    queryKey: [sid, "ledger", day],
    queryFn: () => request<{ day: string; entries: Entry[] }>(`/api/ledger?day=${day}`, { token }),
    enabled: /^\d{4}-\d{2}-\d{2}$/.test(day),
  });
  useLogoutOnExpiry(q.error);
  return q;
}

export function useVerify(day: string) {
  const { token, sid } = useSession();
  const q = useQuery({
    queryKey: [sid, "verify", day],
    queryFn: () => request<VerifyResult>(`/api/ledger/verify?day=${day}`, { token }),
    enabled: /^\d{4}-\d{2}-\d{2}$/.test(day),
  });
  useLogoutOnExpiry(q.error);
  return q;
}
