import { useState } from "react";
import { usePageMeta } from "./lib/pageMeta";
import { AuthPage } from "./pages/AuthPage";
import { LedgerPage } from "./pages/LedgerPage";
import { WalletPage } from "./pages/WalletPage";
import { useSession } from "./session";

type Tab = "wallet" | "ledger";

export const SITE_NOTE = "Amounts are in Indian rupees (INR). Days follow India Standard Time (IST).";

export function App() {
  const { token, logout } = useSession();
  const [tab, setTab] = useState<Tab>("wallet");
  usePageMeta(
    token ? `${tab === "wallet" ? "Wallet" : "Ledger"} | Team Wallet` : "Team Wallet: prepaid business wallet with a tamper-evident ledger (India, INR)",
    !token,
  );

  if (!token) return <AuthPage />;

  return (
    <div className="shell">
      <header className="bar">
        <div className="bar-in">
          <p className="brand">Team Wallet</p>
          <nav aria-label="Main" className="tabs">
            <button type="button" aria-current={tab === "wallet" ? "page" : undefined} onClick={() => setTab("wallet")}>Wallet</button>
            <button type="button" aria-current={tab === "ledger" ? "page" : undefined} onClick={() => setTab("ledger")}>Ledger</button>
          </nav>
          <button type="button" className="btn btn-quiet logout" onClick={logout}>Log out</button>
        </div>
      </header>
      <main className="page">
        <h1 className="page-title">{tab === "wallet" ? "Wallet" : "Ledger"}</h1>
        {tab === "wallet" ? <WalletPage /> : <LedgerPage />}
      </main>
      <footer className="foot"><p>{SITE_NOTE}</p></footer>
    </div>
  );
}
