import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { request } from "../api";
import { MoneyForm } from "../components/MoneyForm";
import { formatINR } from "../lib/money";
import { messageFor } from "../lib/errors";
import { useSession } from "../session";

export function WalletPage() {
  const { token, sid, logout } = useSession();
  const wallet = useQuery({
    queryKey: [sid, "wallet"],
    queryFn: () => request<{ balance: number }>("/api/wallet", { token }),
  });
  const expired = (wallet.error as { code?: string } | null)?.code === "UNAUTHENTICATED";
  useEffect(() => { if (expired) logout(); }, [expired, logout]);

  return (
    <>
      <section className="card balance" aria-labelledby="bal">
        <h2 id="bal">Balance</h2>
        {wallet.isPending && <p>Loading…</p>}
        {wallet.isError && <p role="alert" className="error">{messageFor(wallet.error)}</p>}
        {wallet.data && <p className="amount" aria-live="polite">{formatINR(wallet.data.balance)}</p>}
      </section>
      <MoneyForm title="Top up" path="/api/topups" submitLabel="Add money" />
      <MoneyForm title="Spend" path="/api/spends" submitLabel="Pay" withMemo />
    </>
  );
}
