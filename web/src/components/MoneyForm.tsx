import { useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { type FormEvent, type ReactNode, useRef, useState } from "react";
import { type Entry, request } from "@/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ActionGuard } from "@/lib/actionGuard";
import { messageFor } from "@/lib/errors";
import { useWallet } from "@/hooks";
import { MAX_PAISE, checkAmount, formatINR, parseRupees } from "@/lib/money";
import { amountInWords } from "@/lib/words";
import { useSession } from "@/session";
import { Field, FormMessage } from "./Field";

interface Props {
  title: string;
  description: string;
  icon: ReactNode;
  path: string;
  submitLabel: string;
  withMemo?: boolean;
  /** One-tap amounts in rupees. */
  quick: number[];
  /** Whether the entry raises or lowers the balance, for the "balance after" line. */
  effect: "add" | "subtract";
}

/** Top-up and spend share this form. One guard per form: one submit = one Idempotency-Key. */
export function MoneyForm({ title, description, icon, path, submitLabel, withMemo, quick, effect }: Props) {
  const { token, sid, logout } = useSession();
  const qc = useQueryClient();
  const guard = useRef(new ActionGuard());
  const [amount, setAmount] = useState("");
  const [memo, setMemo] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const wallet = useWallet();

  // Live helpers under the amount box. They only advise; the server decides.
  const parsed = parseRupees(amount);
  const valid = parsed !== null && parsed >= 1 && parsed <= MAX_PAISE;
  const balance = wallet.data?.balance;
  const after = valid && balance !== undefined ? (effect === "add" ? balance + parsed : balance - parsed) : null;
  const rupees = (r: number) => `₹${new Intl.NumberFormat("en-IN").format(r)}`;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSuccess(null);
    const checked = checkAmount(amount);
    if ("error" in checked) return setError(checked.error);
    setError(null);
    const body: Record<string, unknown> = { amount: checked.paise };
    if (withMemo && memo.trim()) body.memo = memo.trim();

    setPending(true);
    try {
      const out = await guard.current.run(JSON.stringify(body), (key) =>
        request<Entry>(path, { method: "POST", token, body, idempotencyKey: key }),
      );
      if (!out.ran) return;
      setSuccess(`Done: ${formatINR(out.value.amount)} recorded.`);
      setAmount("");
      setMemo("");
      void qc.invalidateQueries({ queryKey: [sid] });
    } catch (err) {
      if ((err as { code?: string }).code === "UNAUTHENTICATED") return logout();
      setError(messageFor(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <Card className="gap-4">
      <CardHeader className="gap-1">
        <div className="flex items-center gap-3">
          <span aria-hidden="true" className="flex size-9 items-center justify-center rounded-lg bg-accent text-accent-foreground">{icon}</span>
          <div>
            <CardTitle className="text-base">{title}</CardTitle>
            <CardDescription className="text-[13px]">{description}</CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} noValidate aria-label={title} className="grid gap-4">
          <div className="grid gap-2">
            <Field
              label="Amount (₹)"
              prefix="₹"
              inputMode="decimal"
              enterKeyHint={withMemo ? "next" : "done"}
              autoComplete="off"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="250.00"
              hint={valid ? amountInWords(parsed) : `Up to ${formatINR(MAX_PAISE)} at a time`}
            />
            <div role="group" aria-label="Quick amounts" className="flex flex-wrap gap-2">
              {quick.map((r) => (
                <Button key={r} type="button" variant="outline" size="sm" onClick={() => { setAmount(String(r)); setError(null); setSuccess(null); }}>
                  {rupees(r)}
                </Button>
              ))}
            </div>
            {after !== null && (
              <p className={after < 0 ? "text-sm font-medium text-destructive" : "text-sm text-muted-foreground"}>
                {after < 0
                  ? `This is more than your current balance of ${formatINR(balance ?? 0)}, so it will be refused.`
                  : `Balance after: ${formatINR(after)}`}
              </p>
            )}
          </div>
          {withMemo && (
            <Field label="Memo (optional)" maxLength={140} autoComplete="off" value={memo} onChange={(e) => setMemo(e.target.value)} hint="Up to 140 characters" />
          )}
          <Button type="submit" disabled={pending} className="justify-self-start">
            {pending && <Loader2 className="animate-spin" aria-hidden="true" />}
            {pending ? "Working…" : submitLabel}
          </Button>
          <FormMessage error={error} success={success} />
        </form>
      </CardContent>
    </Card>
  );
}
