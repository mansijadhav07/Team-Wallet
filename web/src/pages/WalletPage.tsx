import { ArrowRight, HandCoins, PlusCircle, Wallet } from "lucide-react";
import { motion } from "motion/react";
import { AnimatedNumber } from "@/components/AnimatedNumber";
import { AMOUNT_COLOR, ENTRY_LABEL, EntryIcon } from "@/components/EntryIcon";
import { MoneyForm } from "@/components/MoneyForm";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useDayLedger, useWallet } from "@/hooks";
import { messageFor } from "@/lib/errors";
import { formatINR } from "@/lib/money";
import { summarize } from "@/lib/summary";
import { formatIST, istToday } from "@/lib/time";
import { cn } from "@/lib/utils";

export function WalletPage({ onOpenLedger }: { onOpenLedger: () => void }) {
  const wallet = useWallet();
  const today = istToday();
  const ledger = useDayLedger(today);
  const sum = ledger.data ? summarize(ledger.data.entries) : null;
  const recent = ledger.data ? [...ledger.data.entries].reverse().slice(0, 5) : [];

  const chips = [
    { label: "Added today", value: sum?.topups },
    { label: "Spent today", value: sum?.spends },
    { label: "Refunded today", value: sum?.refunds },
  ];

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:gap-6">
      <motion.section
        aria-labelledby="bal"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: "easeOut" }}
        className="sticker relative overflow-hidden bg-[linear-gradient(135deg,#142f58,#23487f)] p-5 text-white sm:p-7"
      >
        <div aria-hidden="true" className="animate-morph pointer-events-none absolute -top-16 -right-12 size-56 bg-sky/20" />
        <h2 id="bal" className="relative flex items-center gap-2 font-sans text-sm font-bold">
          <Wallet className="size-4" aria-hidden="true" /> Available balance
        </h2>
        {wallet.isPending && <Skeleton className="mt-3 h-11 w-56 bg-white/15" />}
        {wallet.isError && <p role="alert" className="mt-3 rounded-md bg-white/15 px-3 py-2 text-sm">{messageFor(wallet.error)}</p>}
        {wallet.data && (
          <p className="relative mt-2 font-display text-4xl font-extrabold tracking-tight tabular-nums sm:text-6xl" aria-live="polite">
            <AnimatedNumber paise={wallet.data.balance} />
          </p>
        )}
        <dl className="relative mt-5 grid gap-2 border-t-[1.5px] border-white/25 pt-4 sm:grid-cols-3 sm:gap-6">
          {chips.map((c) => (
            <div key={c.label} className="flex items-baseline justify-between gap-3 sm:block">
              <dt className="text-xs font-semibold text-white/75">{c.label}</dt>
              <dd className="text-sm font-semibold tabular-nums sm:mt-0.5 sm:text-base">
                {c.value === undefined ? <Skeleton className="h-5 w-20 bg-white/15" /> : formatINR(c.value)}
              </dd>
            </div>
          ))}
        </dl>
      </motion.section>

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 sm:gap-6 md:grid-cols-2">
        <MoneyForm title="Top up" description="Add money to your balance" icon={<PlusCircle className="size-[18px]" />} path="/api/topups" submitLabel="Add money" effect="add" quick={[500, 1000, 5000, 10000, 50000]} />
        <MoneyForm title="Spend" description="Pay from your balance" icon={<HandCoins className="size-[18px]" />} path="/api/spends" submitLabel="Pay" withMemo effect="subtract" quick={[100, 250, 500, 1000, 2500]} />
      </div>

      <Card className="gap-0 py-0">
        <CardHeader className="flex flex-row items-center justify-between gap-3 border-b py-4">
          <CardTitle className="text-base">Recent activity</CardTitle>
          <Button variant="ghost" size="sm" onClick={onOpenLedger}>
            View ledger <ArrowRight aria-hidden="true" />
          </Button>
        </CardHeader>
        <CardContent className="p-0">
          {ledger.isPending && <div className="grid gap-3 p-4"><Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-full" /></div>}
          {ledger.data && recent.length === 0 && <p className="p-5 text-sm text-muted-foreground">No activity today yet. Add money to get started.</p>}
          <ul className="divide-y">
            {recent.map((e) => (
              <li key={e.id} className="flex items-center gap-3 px-4 py-3">
                <EntryIcon type={e.type} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{e.memo ?? ENTRY_LABEL[e.type]}</p>
                  <p className="text-xs text-muted-foreground">{formatIST(e.createdAt)}</p>
                </div>
                <p className={cn("text-sm font-semibold tabular-nums whitespace-nowrap", AMOUNT_COLOR[e.type])}>
                  {e.type === "SPEND" ? "-" : "+"}{formatINR(e.amount)}
                </p>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
