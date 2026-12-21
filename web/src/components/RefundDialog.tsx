import { useQueryClient } from "@tanstack/react-query";
import { Loader2, Undo2 } from "lucide-react";
import { type FormEvent, useRef, useState } from "react";
import { toast } from "sonner";
import { type Entry, request } from "@/api";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { ActionGuard } from "@/lib/actionGuard";
import { messageFor } from "@/lib/errors";
import { checkAmount, formatINR } from "@/lib/money";
import { useSession } from "@/session";
import { Field, FormMessage } from "./Field";

/** The Refund action on a payment: asks for an amount in a dialog and shows the API's refusal in plain words. */
export function RefundDialog({ spend }: { spend: Entry }) {
  const { token, sid, logout } = useSession();
  const qc = useQueryClient();
  const guard = useRef(new ActionGuard());
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const label = `Refund payment of ${formatINR(spend.amount)}`;

  function changeOpen(next: boolean) {
    setOpen(next);
    if (!next) { setError(null); setAmount(""); }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const checked = checkAmount(amount);
    if ("error" in checked) return setError(checked.error);
    setError(null);
    const body = { amount: checked.paise };
    setPending(true);
    try {
      const out = await guard.current.run(JSON.stringify(body), (key) =>
        request<Entry>(`/api/spends/${encodeURIComponent(spend.id)}/refunds`, { method: "POST", token, body, idempotencyKey: key }),
      );
      if (!out.ran) return;
      toast.success(`Refunded ${formatINR(out.value.amount)}.`);
      changeOpen(false);
      void qc.invalidateQueries({ queryKey: [sid] });
    } catch (err) {
      if ((err as { code?: string }).code === "UNAUTHENTICATED") return logout();
      setError(messageFor(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" aria-label={label}>
          <Undo2 aria-hidden="true" />
          Refund
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-[calc(100%-2rem)] sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Refund payment</DialogTitle>
          <DialogDescription>
            Payment of {formatINR(spend.amount)}{spend.memo ? `, "${spend.memo}"` : ""}. You can refund all of it or part of it.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate aria-label={label} className="grid gap-4">
          <Field label="Refund amount (₹)" prefix="₹" inputMode="decimal" enterKeyHint="done" autoComplete="off" autoFocus value={amount} onChange={(e) => setAmount(e.target.value)} />
          <FormMessage error={error} />
          <DialogFooter className="gap-2 sm:gap-2">
            <Button type="button" variant="outline" onClick={() => changeOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={pending}>
              {pending && <Loader2 className="animate-spin" aria-hidden="true" />}
              {pending ? "Working…" : "Refund"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
