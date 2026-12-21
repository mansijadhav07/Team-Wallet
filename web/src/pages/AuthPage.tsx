import { type FormEvent, useRef, useState } from "react";
import { SITE_NOTE } from "../App";
import { request } from "../api";
import { Field, FormMessage } from "../components/Field";
import { messageFor } from "../lib/errors";
import { useSession } from "../session";

export function AuthPage() {
  const { login } = useSession();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [businessName, setBusinessName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  const signup = mode === "signup";

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy.current) return; // double-click guard
    if (signup && password.length < 8) return setError("Password must be at least 8 characters.");
    busy.current = true;
    setPending(true);
    setError(null);
    try {
      const body = signup ? { businessName, email, password } : { email, password };
      const { token } = await request<{ token: string }>(signup ? "/api/signup" : "/api/login", { method: "POST", body });
      login(token);
    } catch (err) {
      setError(messageFor(err));
      busy.current = false;
      setPending(false);
    }
  }

  return (
    <div className="shell">
      <main className="auth">
        <section className="auth-intro">
          <h1>Team Wallet</h1>
          <p className="lead">A prepaid wallet for your business, in Indian rupees. Add money, pay from it, and refund payments, with every movement kept in a ledger that shows if it has been tampered with.</p>
        </section>

        <section className="panel auth-form" aria-labelledby="auth-title">
          <h2 id="auth-title" className="panel-title">{signup ? "Create your business" : "Log in"}</h2>
          <form onSubmit={submit} aria-labelledby="auth-title">
            {signup && <Field label="Business name" autoComplete="organization" required value={businessName} onChange={(e) => setBusinessName(e.target.value)} />}
            <Field label="Email" type="email" inputMode="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            <Field
              label="Password"
              type="password"
              autoComplete={signup ? "new-password" : "current-password"}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              hint={signup ? "At least 8 characters" : undefined}
            />
            <button type="submit" className="btn btn-block" disabled={pending}>{pending ? "Please wait…" : signup ? "Sign up" : "Log in"}</button>
            <FormMessage error={error} />
          </form>
          <p className="switch">
            {signup ? "Already have an account? " : "New here? "}
            <button type="button" className="link" onClick={() => { setMode(signup ? "login" : "signup"); setError(null); }}>
              {signup ? "Log in" : "Create a business"}
            </button>
          </p>
        </section>

        <section className="auth-how" aria-labelledby="how">
          <h2 id="how">How it works</h2>
          <ol>
            <li><strong>Top up.</strong> Add money to your balance in rupees and paise.</li>
            <li><strong>Pay.</strong> Spend from the balance with an optional note. A payment is refused if the balance is too low.</li>
            <li><strong>Refund.</strong> Return all or part of any payment.</li>
            <li><strong>Check the ledger.</strong> Each day's entries are chained together with SHA-256, so a changed, removed or reordered entry is flagged.</li>
          </ol>
        </section>
      </main>
      <footer className="foot"><p>{SITE_NOTE}</p></footer>
    </div>
  );
}
