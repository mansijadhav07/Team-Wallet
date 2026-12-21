import { CircleAlert, CircleCheck, CircleDashed, Link2, Loader2, RotateCcw, ShieldCheck, TriangleAlert } from "lucide-react";
import { useEffect, useId, useState } from "react";
import type { Entry, VerifyResult } from "@/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { type BadReason, type ChainResult, type TamperKind, shortDigest, tamper, verifyChainLocal } from "@/lib/chain";
import { formatINR } from "@/lib/money";
import { parseRupees } from "@/lib/money";
import { cn } from "@/lib/utils";

const SELECT = "h-9 pointer-coarse:h-11 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50";
const SUMMARY = "flex min-h-10 cursor-pointer items-center text-sm font-medium select-none pointer-coarse:min-h-11";
const LABEL = { TOPUP: "Top-up", SPEND: "Payment", REFUND: "Refund" } as const;
const REASON: Record<BadReason, string> = {
  seq: "The entry number is out of order, so an entry is missing or has moved.",
  link: "It does not link to the entry before it.",
  digest: "Its details no longer match its digest, so something was changed.",
};

/** The chain, one row per entry, oldest first. */
function ChainList({ entries, result }: { entries: Entry[]; result: ChainResult | null }) {
  return (
    <ol className="grid gap-1.5" aria-label="Digest chain, oldest entry first">
      {entries.map((e, i) => {
        const row = result?.rows[i];
        const status = row?.status ?? "idle";
        return (
          <li key={`${e.id}-${i}`} className={cn("rounded-md border px-3 py-2 text-sm",
            status === "bad" && "border-destructive/40 bg-destructive/8",
            status === "after" && "border-dashed opacity-60",
            status === "ok" && "border-success/30")}>
            <div className="flex items-center gap-2">
              {status === "ok" && <CircleCheck className="size-4 shrink-0 text-success" aria-label="Checks out" />}
              {status === "bad" && <CircleAlert className="size-4 shrink-0 text-destructive" aria-label="Broken here" />}
              {status === "after" && <CircleDashed className="size-4 shrink-0" aria-label="Not trusted" />}
              {status === "idle" && <Link2 className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
              <span className="font-medium">#{e.seq}</span>
              <span className="text-muted-foreground">{LABEL[e.type]}, {formatINR(e.amount)}</span>
            </div>
            <p className="mt-1 font-mono text-xs break-all text-muted-foreground">
              prev {shortDigest(e.previousDigest)} <span aria-hidden="true">→</span> digest {shortDigest(e.digest)}
            </p>
            {row?.status === "bad" && row.reason && <p className="mt-1 text-xs font-medium text-destructive">{REASON[row.reason]}</p>}
            {row?.status === "after" && <p className="mt-1 text-xs">Not trusted: it follows a broken entry.</p>}
          </li>
        );
      })}
    </ol>
  );
}

/**
 * Trust, but verify. The browser recomputes every digest from the entries it was given, using the
 * formula in the brief, and compares the result with the server's own verdict.
 */
export function VerifyPanel({ entries, day, businessId, server }: { entries: Entry[]; day: string; businessId: string; server?: VerifyResult }) {
  const [result, setResult] = useState<ChainResult | null>(null);
  const [running, setRunning] = useState(false);
  const [kind, setKind] = useState<TamperKind>("change");
  const [index, setIndex] = useState(0);
  const [amountText, setAmountText] = useState("");
  const [sim, setSim] = useState<{ entries: Entry[]; result: ChainResult; kind: TamperKind; wasLast: boolean } | null>(null);
  const ids = { kind: useId(), entry: useId(), amount: useId() };

  // A different day, or a changed ledger, makes any earlier result stale.
  const fingerprint = `${day}|${entries.length}|${entries[entries.length - 1]?.digest ?? ""}`;
  useEffect(() => { setResult(null); setSim(null); setIndex(0); }, [fingerprint]);

  async function run() {
    setRunning(true);
    try { setResult(await verifyChainLocal(businessId, day, entries)); } finally { setRunning(false); }
  }

  async function runSim() {
    const parsed = parseRupees(amountText);
    const copy = tamper(entries, kind, index, parsed ?? undefined) as Entry[];
    setSim({ entries: copy, result: await verifyChainLocal(businessId, day, copy), kind, wasLast: kind === "remove" && index === entries.length - 1 });
  }

  const agrees = result && server ? result.ok === server.ok && result.firstBadEntryId === server.firstBadEntryId : null;
  const swapMax = Math.max(0, entries.length - 1);
  const indexLimit = kind === "swap" ? swapMax : entries.length;

  return (
    <Card className="gap-3 py-4 print:hidden">
      <CardHeader className="px-4 pb-0">
        <CardTitle className="flex items-center gap-2 text-base"><ShieldCheck className="size-[18px] text-primary" aria-hidden="true" /> Verify it yourself</CardTitle>
        <CardDescription>Your browser recomputes every digest for this day from the entries shown here, using the formula in the brief. It does not take the server's word for it.</CardDescription>
      </CardHeader>
      <CardContent className="grid grid-cols-[minmax(0,1fr)] gap-4 px-4">
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" onClick={run} disabled={running || entries.length === 0}>
            {running && <Loader2 className="animate-spin" aria-hidden="true" />}
            {running ? "Checking…" : "Check in this browser"}
          </Button>
          {entries.length === 0 && <p className="text-sm text-muted-foreground">No entries on this day to check.</p>}
        </div>

        <div aria-live="polite">
          {result && (
            <p className={cn("flex items-start gap-2 rounded-md border px-3 py-2 text-sm font-medium [overflow-wrap:anywhere]",
              result.ok && agrees !== false ? "border-success/30 bg-success/10 text-success" : "border-destructive/30 bg-destructive/10 text-destructive")}>
              {result.ok && agrees !== false ? <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" /> : <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />}
              <span className="min-w-0">
                {result.ok
                  ? `Checked ${result.count} ${result.count === 1 ? "entry" : "entries"} in your browser. The chain is intact`
                  : `Broken at entry ${result.firstBadEntryId}`}
                {agrees === true && " and it matches the server's answer."}
                {agrees === false && ". This does not match the server's answer, so something is wrong."}
                {agrees === null && "."}
              </span>
            </p>
          )}
        </div>

        <details className="group rounded-md border px-3 pb-3">
          <summary className={SUMMARY}>Show the chain</summary>
          <div className="mt-1"><ChainList entries={entries} result={result} /></div>
        </details>

        <details className="rounded-md border px-3 pb-3">
          <summary className={SUMMARY}>Try breaking it</summary>
          <div className="mt-1 grid grid-cols-[minmax(0,1fr)] gap-3">
            <p className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">Only a copy in your browser is changed. Your real ledger is never touched.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor={ids.kind}>What to do</Label>
                <select id={ids.kind} className={SELECT} value={kind} onChange={(e) => { setKind(e.target.value as TamperKind); setIndex(0); setSim(null); }}>
                  <option value="change">Change an amount</option>
                  <option value="remove">Remove an entry</option>
                  <option value="swap">Swap with the next entry</option>
                </select>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor={ids.entry}>Which entry</Label>
                <select id={ids.entry} className={SELECT} value={index} onChange={(e) => { setIndex(Number(e.target.value)); setSim(null); }}>
                  {entries.slice(0, indexLimit).map((e, i) => <option key={e.id} value={i}>#{e.seq} {LABEL[e.type]}, {formatINR(e.amount)}</option>)}
                </select>
              </div>
            </div>
            {kind === "change" && (
              <div className="grid max-w-60 gap-1.5">
                <Label htmlFor={ids.amount}>New amount (₹)</Label>
                <Input id={ids.amount} inputMode="decimal" autoComplete="off" placeholder="Any other amount" value={amountText} onChange={(e) => setAmountText(e.target.value)} />
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" onClick={runSim} disabled={entries.length === 0 || (kind === "swap" && entries.length < 2)}>
                <TriangleAlert aria-hidden="true" /> Tamper with the copy
              </Button>
              {sim && <Button type="button" variant="ghost" onClick={() => setSim(null)}><RotateCcw aria-hidden="true" /> Reset</Button>}
            </div>
            <div aria-live="polite">
              {sim && (
                <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
                  <p className={cn("rounded-md border px-3 py-2 text-sm font-medium [overflow-wrap:anywhere]", sim.result.ok ? "border-border bg-muted" : "border-destructive/30 bg-destructive/10 text-destructive")}>
                    {sim.result.ok
                      ? sim.wasLast
                        ? "The chain still looks intact. Removing the very last entry of a day cannot be caught from the chain alone, because nothing comes after it to point back at it."
                        : "The chain still looks intact."
                      : `Broken at entry ${sim.result.firstBadEntryId}. Every entry after it can no longer be trusted.`}
                  </p>
                  <ChainList entries={sim.entries} result={sim.result} />
                </div>
              )}
            </div>
          </div>
        </details>
      </CardContent>
    </Card>
  );
}
