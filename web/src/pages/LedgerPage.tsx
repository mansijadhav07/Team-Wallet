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
    <div className="stack">
      <section className="panel toolbar" aria-label="Choose a day">
        <Field label="Day (IST)" type="date" value={day} onChange={(e) => setDay(e.target.value)} />
        <p className="status" aria-live="polite">
          {verify.isPending && dayOk && <span className="muted">Checking ledger…</span>}
          {verify.isError && <span className="msg-text-error">{messageFor(verify.error)}</span>}
          {verify.data && (verify.data.ok
            ? <strong className="badge badge-ok">Verified</strong>
            : <strong className="badge badge-bad">Broken at entry {verify.data.firstBadEntryId}</strong>)}
          {verify.data && <span className="muted">{verify.data.count} {verify.data.count === 1 ? "entry" : "entries"}</span>}
        </p>
      </section>

      {ledger.isError && <p role="alert" className="msg msg-error">{messageFor(ledger.error)}</p>}
      {ledger.isPending && dayOk && <p className="muted">Loading…</p>}
      {ledger.data && entries.length === 0 && <p className="muted empty">No entries on this day.</p>}

      {entries.length > 0 && (
        <div className="entries-wrap">
          <div className="entry-head" aria-hidden="true">
            <span className="c-seq">#</span><span className="c-time">Time (IST)</span><span className="c-type">Type</span>
            <span className="c-detail">Details</span><span className="c-amt">Amount</span><span className="c-act" />
          </div>
          <ul className="entries" aria-label={`Entries for ${day}, newest first`}>
            {entries.map((e) => (
              <li key={e.id} className={`entry t-${e.type.toLowerCase()}`}>
                <span className="c-seq">#{e.seq}</span>
                <time className="c-time" dateTime={e.createdAt}>{formatIST(e.createdAt)}</time>
                <span className="c-type">{LABEL[e.type]}</span>
                <div className="c-detail">
                  {e.memo && <span className="memo">{e.memo}</span>}
                  {e.refundOf && <span className="sub">Refund of {e.refundOf}</span>}
                  <span className="sub mono">{e.id}</span>
                </div>
                <span className="c-amt">{e.type === "SPEND" ? "-" : "+"}{formatINR(e.amount)}</span>
                {e.type === "SPEND" ? <RefundForm spend={e} /> : <div className="c-act" />}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
