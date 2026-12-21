import { BookOpen, ChevronLeft, ChevronRight, ShieldAlert, ShieldCheck } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { Suspense, lazy, useState } from "react";
import { AnimatedNumber } from "@/components/AnimatedNumber";
import { AMOUNT_COLOR, ENTRY_LABEL, EntryIcon } from "@/components/EntryIcon";
import { RefundDialog } from "@/components/RefundDialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { useDayLedger, useVerify } from "@/hooks";
import { messageFor } from "@/lib/errors";
import { formatINR } from "@/lib/money";
import { summarize } from "@/lib/summary";
import { formatIST, istToday, shiftDay } from "@/lib/time";
import { cn } from "@/lib/utils";

// The chart library is large, so it is only fetched when a ledger with entries is shown.
const LedgerChart = lazy(() => import("@/components/LedgerChart"));

export function LedgerPage() {
  const [day, setDay] = useState(istToday);
  const dayOk = /^\d{4}-\d{2}-\d{2}$/.test(day);
  const ledger = useDayLedger(day);
  const verify = useVerify(day);

  // Newest first for display; the API returns oldest first (by seq).
  const entries = ledger.data ? [...ledger.data.entries].reverse() : [];
  const sum = ledger.data ? summarize(ledger.data.entries) : null;
  const tiles = [
    { label: "Top-ups", value: sum?.topups, tone: "text-success" },
    { label: "Payments", value: sum?.spends, tone: "text-destructive" },
    { label: "Refunds", value: sum?.refunds, tone: "text-primary" },
    { label: "Net movement", value: sum?.net, tone: "text-foreground" },
  ];

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:gap-6">
      <Card className="py-4">
        <CardContent className="flex flex-wrap items-end gap-x-6 gap-y-4">
          <div className="grid w-full max-w-72 gap-1.5">
            <Label htmlFor="ledger-day">Day (IST)</Label>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="icon" aria-label="Previous day" disabled={!dayOk} onClick={() => setDay(shiftDay(day, -1))}>
                <ChevronLeft aria-hidden="true" />
              </Button>
              <Input id="ledger-day" type="date" className="min-w-0 flex-1" value={day} onChange={(e) => setDay(e.target.value)} />
              <Button variant="outline" size="icon" aria-label="Next day" disabled={!dayOk} onClick={() => setDay(shiftDay(day, 1))}>
                <ChevronRight aria-hidden="true" />
              </Button>
            </div>
          </div>
          <p className="flex min-h-9 flex-wrap items-center gap-x-3 gap-y-1 pointer-coarse:min-h-11" aria-live="polite">
            {verify.isPending && dayOk && <Skeleton className="h-7 w-28" />}
            {verify.isError && <span className="text-sm font-medium text-destructive">{messageFor(verify.error)}</span>}
            <AnimatePresence mode="wait" initial={false}>
              {verify.data && (
                <motion.strong
                  key={verify.data.ok ? "ok" : "bad"}
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.18 }}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-semibold break-all",
                    verify.data.ok ? "border-success/30 bg-success/10 text-success" : "border-destructive/30 bg-destructive/10 text-destructive",
                  )}
                >
                  {verify.data.ok ? <ShieldCheck className="size-4 shrink-0" aria-hidden="true" /> : <ShieldAlert className="size-4 shrink-0" aria-hidden="true" />}
                  {verify.data.ok ? "Verified" : `Broken at entry ${verify.data.firstBadEntryId}`}
                </motion.strong>
              )}
            </AnimatePresence>
            {verify.data && <span className="text-sm text-muted-foreground">{verify.data.count} {verify.data.count === 1 ? "entry" : "entries"}</span>}
          </p>
        </CardContent>
      </Card>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 sm:gap-4">
        {tiles.map((t) => (
          <Card key={t.label} className="min-w-0 gap-1 py-3.5 sm:py-4">
            <CardHeader className="px-3.5 pb-0 sm:px-4"><p className="text-xs font-medium text-muted-foreground">{t.label}</p></CardHeader>
            <CardContent className="px-3.5 sm:px-4">
              {t.value === undefined ? <Skeleton className="h-7 w-24" /> : (
                <p className={cn("text-base font-semibold tabular-nums break-words sm:text-lg", t.tone)}><AnimatedNumber paise={t.value} /></p>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      {ledger.isError && <p role="alert" className="rounded-md border border-destructive/25 bg-destructive/8 px-3 py-2 text-sm font-medium text-destructive">{messageFor(ledger.error)}</p>}
      {ledger.isPending && dayOk && <Card className="gap-3 p-4"><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" /></Card>}

      {ledger.data && entries.length === 0 && (
        <Card className="items-center gap-2 py-10 text-center">
          <BookOpen className="size-8 text-muted-foreground" aria-hidden="true" />
          <p className="text-sm text-muted-foreground">No entries on this day.</p>
        </Card>
      )}

      {entries.length > 1 && (
        <Card className="gap-2 py-4">
          <CardHeader className="px-4 pb-0"><CardTitle className="text-base">Net movement through the day</CardTitle></CardHeader>
          <CardContent className="px-2 sm:px-4">
            <Suspense fallback={<Skeleton className="h-44 w-full sm:h-52" />}>
              <LedgerChart entries={ledger.data ? ledger.data.entries : []} />
            </Suspense>
          </CardContent>
        </Card>
      )}

      {entries.length > 0 && (
        <Card className="gap-0 overflow-hidden py-0">
          <ul key={day} className="entries divide-y" aria-label={`Entries for ${day}, newest first`}>
            {entries.map((e, i) => (
              <motion.li
                key={e.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, delay: Math.min(i, 8) * 0.035, ease: "easeOut" }}
                className="flex gap-3 px-4 py-4"
              >
                <EntryIcon type={e.type} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="font-medium">{ENTRY_LABEL[e.type]}</span>
                    <span className={cn("font-semibold tabular-nums whitespace-nowrap", AMOUNT_COLOR[e.type])}>
                      {e.type === "SPEND" ? "-" : "+"}{formatINR(e.amount)}
                    </span>
                  </div>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[13px] text-muted-foreground">
                    <time dateTime={e.createdAt}>{formatIST(e.createdAt)}</time>
                    <span aria-hidden="true">/</span>
                    <span>#{e.seq}</span>
                  </p>
                  {e.memo && <p className="mt-1.5 text-sm break-words">{e.memo}</p>}
                  {e.refundOf && <p className="mt-1 text-xs break-all text-muted-foreground">Refund of {e.refundOf}</p>}
                  <p className="mt-1 font-mono text-xs break-all text-muted-foreground">{e.id}</p>
                  {e.type === "SPEND" && <div className="mt-3"><RefundDialog spend={e} /></div>}
                </div>
              </motion.li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
