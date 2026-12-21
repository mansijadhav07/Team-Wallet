import { LogOut } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { BrandMark } from "@/components/Brand";
import { Button } from "@/components/ui/button";
import { Toaster } from "@/components/ui/sonner";
import { usePageMeta } from "@/lib/pageMeta";
import { cn } from "@/lib/utils";
import { AuthPage } from "@/pages/AuthPage";
import { LedgerPage } from "@/pages/LedgerPage";
import { WalletPage } from "@/pages/WalletPage";
import { useSession } from "@/session";

type Tab = "wallet" | "ledger";

export const SITE_NOTE = "Amounts are in Indian rupees (INR). Days follow India Standard Time (IST).";

export function App() {
  const { token, logout } = useSession();
  const [tab, setTab] = useState<Tab>("wallet");
  usePageMeta(
    token ? `${tab === "wallet" ? "Wallet" : "Ledger"} | Team Wallet` : "Team Wallet: prepaid business wallet with a tamper-evident ledger (India, INR)",
    !token,
  );

  // The Toaster lives inside the keyed app tree, so toasts disappear with the session.
  if (!token) return <><AuthPage /><Toaster position="top-center" /></>;

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="safe-top sticky top-0 z-20 print:hidden border-b bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/70">
        <div className="safe-x mx-auto flex w-full max-w-5xl flex-wrap items-center gap-x-4 sm:flex-nowrap">
          <div className="flex items-center gap-2.5 py-3">
            <BrandMark />
            <p className="text-[15px] font-semibold tracking-tight">Team Wallet</p>
          </div>
          <nav aria-label="Main" className="order-3 -mb-px flex w-full gap-1 sm:order-none sm:ml-4 sm:w-auto sm:self-stretch">
            {(["wallet", "ledger"] as const).map((t) => (
              <button
                key={t}
                type="button"
                data-nav
                aria-current={tab === t ? "page" : undefined}
                onClick={() => setTab(t)}
                className={cn(
                  "relative flex min-h-11 items-center px-3 text-sm font-medium transition-colors pointer-coarse:text-base sm:min-h-14",
                  tab === t ? "text-primary" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {t === "wallet" ? "Wallet" : "Ledger"}
                {tab === t && <motion.span layoutId="nav-underline" className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-primary" />}
              </button>
            ))}
          </nav>
          <Button variant="outline" size="sm" className="ml-auto" onClick={logout}>
            <LogOut aria-hidden="true" /> Log out
          </Button>
        </div>
      </header>

      <main className="safe-x mx-auto w-full max-w-5xl flex-1 py-5 sm:py-8">
        <h1 className="mb-4 text-xl font-semibold tracking-tight sm:mb-6 sm:text-2xl print:hidden">{tab === "wallet" ? "Wallet" : "Ledger"}</h1>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={tab} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.16 }}>
            {tab === "wallet" ? <WalletPage onOpenLedger={() => setTab("ledger")} /> : <LedgerPage />}
          </motion.div>
        </AnimatePresence>
      </main>

      <footer className="safe-x safe-bottom border-t py-4 text-[13px] text-muted-foreground">
        <p className="mx-auto max-w-5xl">{SITE_NOTE}</p>
      </footer>
      <Toaster position="top-center" />
    </div>
  );
}
