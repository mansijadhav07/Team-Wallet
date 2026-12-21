import { useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { type FormEvent, type ReactNode, useRef, useState } from "react";
import { type Entry, request } from "@/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ActionGuard } from "@/lib/actionGuard";
import { messageFor } from "@/lib/errors";
import { checkAmount, formatINR } from "@/lib/money";
import { useSession } from "@/session";
import { Field, FormMessage } from "./Field";

interface Props {
  title: string;
  description: string;
  icon: ReactNode;
  path: string;
  submitLabel: string;
  withMemo?: boolean;
}

/** Top-up and spend share this form. One guard per form: one submit = one Idempotency-Key. */
export function MoneyForm({ title, description, icon, path, submitLabel, withMemo }: Props) {
  const { token, sid, logout } = useSession();
  const qc = useQueryClient();
  const guard = useRef(new ActionGuard());
  const [amount, setAmount] = useState("");
  const [memo, setMemo] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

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
          <Field label="Amount (₹)" prefix="₹" inputMode="decimal" enterKeyHint={withMemo ? "next" : "done"} autoComplete="off" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="250.00" />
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
