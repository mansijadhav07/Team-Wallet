import { useState } from "react";
import { AuthPage } from "./pages/AuthPage";
import { LedgerPage } from "./pages/LedgerPage";
import { WalletPage } from "./pages/WalletPage";
import { useSession } from "./session";

type Tab = "wallet" | "ledger";

export function App() {
  const { token, logout } = useSession();
  const [tab, setTab] = useState<Tab>("wallet");

  if (!token) return <AuthPage />;

  return (
    <>
      <header className="topbar">
        <h1>Team Wallet</h1>
        <button type="button" className="secondary" onClick={logout}>Log out</button>
      </header>
      <nav aria-label="Main">
        <button type="button" aria-current={tab === "wallet" ? "page" : undefined} onClick={() => setTab("wallet")}>Wallet</button>
        <button type="button" aria-current={tab === "ledger" ? "page" : undefined} onClick={() => setTab("ledger")}>Ledger</button>
      </nav>
      <main>{tab === "wallet" ? <WalletPage /> : <LedgerPage />}</main>
    </>
  );
}
