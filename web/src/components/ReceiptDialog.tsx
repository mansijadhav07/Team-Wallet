import { Check, Copy, Download, FileText, ShieldCheck, ShieldX } from "lucide-react";
import { useEffect, useState } from "react";
import type { Entry } from "@/api";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { copyText, downloadFile } from "@/lib/browser";
import { entryDigest } from "@/lib/chain";
import { formatINR } from "@/lib/money";
import { DIGEST_FORMULA, receiptJson, receiptText } from "@/lib/receipt";
import { formatIST } from "@/lib/time";
import { useSession } from "@/session";
import { cn } from "@/lib/utils";

const TYPE_LABEL = { TOPUP: "Top-up", SPEND: "Payment", REFUND: "Refund" } as const;

function Row({ label, children, mono }: { label: string; children: React.ReactNode; mono?: boolean }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-0.5 sm:grid-cols-[8.5rem_minmax(0,1fr)] sm:gap-3">
      <dt className="text-xs font-medium text-muted-foreground sm:pt-0.5">{label}</dt>
      <dd className={cn("min-w-0 text-sm [overflow-wrap:anywhere]", mono && "font-mono text-xs leading-relaxed")}>{children}</dd>
    </div>
  );
}

/** A proof of one entry that can be copied, saved, or re-checked by anyone with the formula. */
export function ReceiptDialog({ entry }: { entry: Entry }) {
  const { businessId } = useSession();
  const [open, setOpen] = useState(false);
  const [match, setMatch] = useState<boolean | null>(null);
  const [copied, setCopied] = useState(false);

  // Recompute this entry's digest in the browser each time the receipt is opened.
  useEffect(() => {
    if (!open || !businessId) return;
    let live = true;
    void entryDigest(entry.previousDigest, entry, businessId).then((d) => { if (live) setMatch(d === entry.digest); });
    return () => { live = false; };
  }, [open, entry, businessId]);

  if (!businessId) return null;

  async function copy() {
    const ok = await copyText(receiptText(entry, businessId!));
    setCopied(ok);
    if (ok) setTimeout(() => setCopied(false), 2000);
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) { setMatch(null); setCopied(false); } }}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" aria-label={`Receipt for entry number ${entry.seq}`}>
          <FileText aria-hidden="true" /> Receipt
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] max-w-[calc(100%-2rem)] grid-cols-[minmax(0,1fr)] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Receipt</DialogTitle>
          <DialogDescription>A proof of this entry. Anyone can re-check it with the formula below.</DialogDescription>
        </DialogHeader>
        <dl className="grid grid-cols-[minmax(0,1fr)] gap-3">
          <Row label="Type">{TYPE_LABEL[entry.type]}</Row>
          <Row label="Amount"><span className="font-semibold tabular-nums">{formatINR(entry.amount)}</span> ({entry.amount} paise)</Row>
          {entry.memo && <Row label="Memo">{entry.memo}</Row>}
          {entry.refundOf && <Row label="Refund of" mono>{entry.refundOf}</Row>}
          <Row label="Recorded">{formatIST(entry.createdAt)}</Row>
          <Row label="Exact time (UTC)" mono>{entry.createdAt}</Row>
          <Row label="Day and number">{entry.day}, entry #{entry.seq}</Row>
          <Row label="Entry id" mono>{entry.id}</Row>
          <Row label="Business" mono>{businessId}</Row>
          <Row label="Previous digest" mono>{entry.previousDigest}</Row>
          <Row label="Digest" mono>{entry.digest}</Row>
        </dl>
        <p className="rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">Digest = {DIGEST_FORMULA}.</p>
        <p aria-live="polite" className={cn("flex items-center gap-2 text-sm font-medium", match === false ? "text-destructive" : "text-success")}>
          {match === null && <span className="text-muted-foreground">Checking digest in your browser…</span>}
          {match === true && <><ShieldCheck className="size-4" aria-hidden="true" /> Digest check: matches. Recomputed in your browser.</>}
          {match === false && <><ShieldX className="size-4" aria-hidden="true" /> Digest check: does not match.</>}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button type="button" onClick={copy}>
            {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
            {copied ? "Copied" : "Copy receipt"}
          </Button>
          <Button type="button" variant="outline" onClick={() => downloadFile(`team-wallet-receipt-${entry.id}.json`, "application/json", receiptJson(entry, businessId))}>
            <Download aria-hidden="true" /> Download JSON
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
