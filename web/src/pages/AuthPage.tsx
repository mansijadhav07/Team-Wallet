import { type FormEvent, useRef, useState } from "react";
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
    <main className="auth">
      <h1>Team Wallet</h1>
      <form onSubmit={submit} className="card" aria-label={signup ? "Sign up" : "Log in"}>
        <h2>{signup ? "Create your business" : "Log in"}</h2>
        {signup && <Field label="Business name" autoComplete="organization" required value={businessName} onChange={(e) => setBusinessName(e.target.value)} />}
        <Field label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <Field
          label="Password"
          type="password"
          autoComplete={signup ? "new-password" : "current-password"}
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          hint={signup ? "At least 8 characters" : undefined}
        />
        <button type="submit" disabled={pending}>{pending ? "Please wait…" : signup ? "Sign up" : "Log in"}</button>
        <FormMessage error={error} />
        <p>
          {signup ? "Already have an account? " : "New here? "}
          <button type="button" className="link" onClick={() => { setMode(signup ? "login" : "signup"); setError(null); }}>
            {signup ? "Log in" : "Create a business"}
          </button>
        </p>
      </form>
    </main>
  );
}
