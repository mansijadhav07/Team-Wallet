import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { request } from "../api";
import { MoneyForm } from "../components/MoneyForm";
import { messageFor } from "../lib/errors";
import { formatINR } from "../lib/money";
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
    <div className="stack">
      <section className="panel stat" aria-labelledby="bal">
        <h2 id="bal" className="stat-label">Balance</h2>
        {wallet.isPending && <p className="muted">Loading…</p>}
        {wallet.isError && <p role="alert" className="msg msg-error">{messageFor(wallet.error)}</p>}
        {wallet.data && <p className="stat-value" aria-live="polite">{formatINR(wallet.data.balance)}</p>}
      </section>
      <div className="cols">
        <MoneyForm title="Top up" path="/api/topups" submitLabel="Add money" />
        <MoneyForm title="Spend" path="/api/spends" submitLabel="Pay" withMemo />
      </div>
    </div>
  );
}
