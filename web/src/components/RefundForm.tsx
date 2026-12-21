import { useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { type Entry, request } from "../api";
import { ActionGuard } from "../lib/actionGuard";
import { messageFor } from "../lib/errors";
import { checkAmount, formatINR } from "../lib/money";
import { useSession } from "../session";
import { Field, FormMessage } from "./Field";

/** The Refund action on a spend row: asks for an amount, shows the API's refusal in plain words. */
export function RefundForm({ spend }: { spend: Entry }) {
  const { token, sid, logout } = useSession();
  const qc = useQueryClient();
  const guard = useRef(new ActionGuard());
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);

  // Keyboard users: put focus back on the Refund button after closing the form.
  useEffect(() => {
    if (wasOpen.current && !open) opener.current?.focus();
    wasOpen.current = open;
  }, [open]);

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
      setSuccess(`Refunded ${formatINR(out.value.amount)}.`);
      setAmount("");
      setOpen(false);
      void qc.invalidateQueries({ queryKey: [sid] });
    } catch (err) {
      if ((err as { code?: string }).code === "UNAUTHENTICATED") return logout();
      setError(messageFor(err));
    } finally {
      setPending(false);
    }
  }

  const label = `Refund payment of ${formatINR(spend.amount)}`;
  // Two direct children of the ledger row's grid: the button (action column) and, when open, a full-width form row.
  return (
    <>
      <div className="c-act">
        {!open && (
          <button ref={opener} type="button" className="btn btn-quiet" onClick={() => { setOpen(true); setSuccess(null); }} aria-label={label}>
            Refund
          </button>
        )}
      </div>
      {(open || error || success) && (
        <div className="c-refund">
          {open && (
            <form onSubmit={submit} noValidate aria-label={label} className="inline-form">
              <Field label="Refund amount (₹)" inputMode="decimal" enterKeyHint="done" autoComplete="off" autoFocus value={amount} onChange={(e) => setAmount(e.target.value)} />
              <div className="actions">
                <button type="submit" className="btn" disabled={pending}>{pending ? "Working…" : "Refund"}</button>
                <button type="button" className="btn btn-quiet" onClick={() => { setOpen(false); setError(null); }}>Cancel</button>
              </div>
            </form>
          )}
          <FormMessage error={error} success={success} />
        </div>
      )}
    </>
  );
}
