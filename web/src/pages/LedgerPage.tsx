import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { type Entry, type VerifyResult, request } from "../api";
import { Field } from "../components/Field";
import { RefundForm } from "../components/RefundForm";
import { messageFor } from "../lib/errors";
import { formatINR } from "../lib/money";
import { formatIST, istToday } from "../lib/time";
import { useSession } from "../session";

const LABEL: Record<Entry["type"], string> = { TOPUP: "Top-up", SPEND: "Payment", REFUND: "Refund" };

export function LedgerPage() {
  const { token, sid, logout } = useSession();
  const [day, setDay] = useState(istToday);
  const dayOk = /^\d{4}-\d{2}-\d{2}$/.test(day);

  const ledger = useQuery({
    queryKey: [sid, "ledger", day],
    queryFn: () => request<{ day: string; entries: Entry[] }>(`/api/ledger?day=${day}`, { token }),
    enabled: dayOk,
  });
  const verify = useQuery({
    queryKey: [sid, "verify", day],
    queryFn: () => request<VerifyResult>(`/api/ledger/verify?day=${day}`, { token }),
    enabled: dayOk,
  });
  const expired = [ledger.error, verify.error].some((e) => (e as { code?: string } | null)?.code === "UNAUTHENTICATED");
  useEffect(() => { if (expired) logout(); }, [expired, logout]);

  // Newest first for display; the API returns oldest first (by seq).
  const entries = ledger.data ? [...ledger.data.entries].reverse() : [];

  return (
    <>
      <section className="card">
        <h2>Ledger</h2>
        <Field label="Day (IST)" type="date" value={day} onChange={(e) => setDay(e.target.value)} />
        <p className="verify" aria-live="polite">
          {verify.isPending && dayOk && "Checking ledger…"}
          {verify.isError && <span className="error">{messageFor(verify.error)}</span>}
          {verify.data && (verify.data.ok
            ? <strong className="ok">Verified</strong>
            : <strong className="bad">Broken at entry {verify.data.firstBadEntryId}</strong>)}
          {verify.data && <span className="muted"> · {verify.data.count} {verify.data.count === 1 ? "entry" : "entries"}</span>}
        </p>
      </section>

      {ledger.isError && <p role="alert" className="error">{messageFor(ledger.error)}</p>}
      {ledger.isPending && dayOk && <p>Loading…</p>}
      {ledger.data && entries.length === 0 && <p className="muted">No entries on this day.</p>}

      <ul className="entries" aria-label={`Entries for ${day}, newest first`}>
        {entries.map((e) => (
          <li key={e.id} className={`entry ${e.type.toLowerCase()}`}>
            <div className="line">
              <span className="kind">{LABEL[e.type]}</span>
              <span className="amt">{e.type === "SPEND" ? "−" : "+"}{formatINR(e.amount)}</span>
            </div>
            <div className="meta">
              <time dateTime={e.createdAt}>{formatIST(e.createdAt)}</time>
              <span>#{e.seq}</span>
            </div>
            {e.memo && <div className="memo">{e.memo}</div>}
            {e.refundOf && <div className="muted small-text">Refund of {e.refundOf}</div>}
            <div className="muted small-text id">{e.id}</div>
            {e.type === "SPEND" && <RefundForm spend={e} />}
          </li>
        ))}
      </ul>
    </>
  );
}
