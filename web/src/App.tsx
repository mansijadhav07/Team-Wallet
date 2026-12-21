import { LogOut } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { BrandMark } from "@/components/Brand";
import { Button } from "@/components/ui/button";
import { Toaster } from "@/components/ui/sonner";
import { usePageMeta } from "@/lib/pageMeta";
import { cn } from "@/lib/utils";
import { AccountPage } from "@/pages/AccountPage";
import { AuthPage } from "@/pages/AuthPage";
import { LedgerPage } from "@/pages/LedgerPage";
import { WalletPage } from "@/pages/WalletPage";
import { useSession } from "@/session";

type Tab = "wallet" | "ledger" | "account";
const TAB_LABEL: Record<Tab, string> = { wallet: "Wallet", ledger: "Ledger", account: "Account" };

export const SITE_NOTE = "Amounts are in Indian rupees (INR). Days follow India Standard Time (IST).";

export function App() {
  const { token, logout } = useSession();
  const [tab, setTab] = useState<Tab>("wallet");
  usePageMeta(
    token ? `${TAB_LABEL[tab]} | Team Wallet` : "Team Wallet: prepaid business wallet with a tamper-evident ledger (India, INR)",
    !token,
  );

  // The Toaster lives inside the keyed app tree, so toasts disappear with the session.
  if (!token) return <><AuthPage /><Toaster position="top-center" /></>;

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="safe-top sticky top-0 z-30 px-3 pt-3 print:hidden">
        <div className="sticker mx-auto flex w-full max-w-5xl flex-wrap items-center gap-x-3 bg-white py-1.5 pr-2 pl-3 sm:h-16 sm:flex-nowrap sm:py-0 sm:pl-4">
          <div className="flex items-center gap-2.5 py-1.5">
            <BrandMark />
            <p className="font-display text-base font-bold tracking-tight">Team Wallet</p>
          </div>
          <nav aria-label="Main" className="order-3 flex w-full gap-1.5 pt-1 pb-1.5 sm:order-none sm:ml-3 sm:w-auto sm:p-0">
            {(["wallet", "ledger", "account"] as const).map((t) => (
              <button
                key={t}
                type="button"
                data-nav
                aria-current={tab === t ? "page" : undefined}
                onClick={() => setTab(t)}
                className={cn(
                  "relative flex min-h-11 flex-1 items-center justify-center rounded-[10px] px-4 text-sm font-bold transition-colors pointer-coarse:text-base sm:min-h-10 sm:flex-none",
                  tab === t ? "text-ink" : "text-muted-foreground hover:text-ink",
                )}
              >
                {tab === t && <motion.span layoutId="nav-pill" transition={{ type: "spring", stiffness: 500, damping: 38 }} className="absolute inset-0 -z-0 rounded-[10px] border-[1.5px] border-[var(--line)] bg-gold" />}
                <span className="relative">{TAB_LABEL[t]}</span>
              </button>
            ))}
          </nav>
          <Button variant="outline" size="sm" className="ml-auto" onClick={logout}>
            <LogOut aria-hidden="true" /> Log out
          </Button>
        </div>
      </header>

      <main className="safe-x mx-auto w-full max-w-5xl flex-1 py-5 sm:py-8">
        <h1 className="mb-4 text-2xl font-extrabold tracking-tight sm:mb-6 sm:text-4xl print:hidden">{TAB_LABEL[tab]}</h1>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={tab} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.16 }}>
            {tab === "wallet" ? <WalletPage onOpenLedger={() => setTab("ledger")} /> : tab === "ledger" ? <LedgerPage /> : <AccountPage />}
          </motion.div>
        </AnimatePresence>
      </main>

      <footer className="safe-x safe-bottom py-4 text-[13px] text-muted-foreground">
        <p className="mx-auto max-w-5xl">{SITE_NOTE}</p>
      </footer>
      <Toaster position="top-center" />
    </div>
  );
}
