import { Loader2, MailCheck } from "lucide-react";
import { motion } from "motion/react";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { ApiError, request } from "@/api";
import { Field, FormMessage } from "@/components/Field";
import { PasswordField } from "@/components/PasswordField";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { messageFor } from "@/lib/errors";
import { MIN_PASSWORD } from "@/lib/password";
import { takeResetToken } from "@/lib/resetLink";
import { useSession } from "@/session";

type Mode = "login" | "signup" | "forgot" | "reset";
const RESEND_AFTER_S = 30;
const TITLES: Record<Mode, string> = { login: "Log in", signup: "Create your business", forgot: "Reset your password", reset: "Choose a new password" };

/** Log in, sign up, forgot password and reset password, in one card. */
export function AuthCard({ onModeChange }: { onModeChange?: (m: Mode) => void }) {
  const { login, notice } = useSession();
  const [resetToken, setResetToken] = useState<string | null>(() => takeResetToken());
  const [mode, setModeState] = useState<Mode>(() => (resetToken ? "reset" : "login"));
  const [businessName, setBusinessName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState<{ to: string; link?: string } | null>(null);
  const [wait, setWait] = useState(0);
  const [badLink, setBadLink] = useState(false);
  const busy = useRef(false);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  function setMode(m: Mode) {
    setModeState(m);
    setError(null);
    setInfo(null);
    setSent(null);
    setBadLink(false);
    setPassword("");
    onModeChange?.(m);
  }

  async function run(fn: () => Promise<void>) {
    if (busy.current) return; // double-click guard
    busy.current = true;
    setPending(true);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(messageFor(err));
      if (err instanceof ApiError && err.code === "INVALID_RESET_TOKEN") setBadLink(true);
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  async function sendLink() {
    const r = await request<{ ok: true; resetLink?: string }>("/api/forgot-password", { method: "POST", body: { email: email.trim() } });
    setSent({ to: email.trim(), link: r.resetLink });
    setWait(RESEND_AFTER_S);
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (mode === "forgot") return void run(sendLink);
    if ((mode === "signup" || mode === "reset") && password.length < MIN_PASSWORD) return setError(`Password must be at least ${MIN_PASSWORD} characters.`);
    void run(async () => {
      if (mode === "reset") {
        await request("/api/reset-password", { method: "POST", body: { token: resetToken, password } });
        setResetToken(null);
        setModeState("login");
        setPassword("");
        setInfo("Your password has been changed. Log in with your new password.");
        return;
      }
      const signup = mode === "signup";
      const body = signup ? { businessName, email, password } : { email, password };
      const { token } = await request<{ token: string }>(signup ? "/api/signup" : "/api/login", { method: "POST", body });
      login(token);
    });
  }

  const signup = mode === "signup";
  return (
    <Card className="gap-5 bg-white">
      <CardHeader>
        <h2 id="auth-title" className="font-display text-xl leading-none font-extrabold">{TITLES[mode]}</h2>
      </CardHeader>
      <CardContent>
        {notice && mode === "login" && !info && <FormMessage error={notice} />}
        {info && <FormMessage success={info} />}

        {mode === "forgot" && sent ? (
          <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="grid gap-4">
            <p className="flex items-start gap-3 rounded-md border border-success/25 bg-success/8 px-3 py-3 text-sm">
              <MailCheck className="mt-0.5 size-5 shrink-0 text-success" aria-hidden="true" />
              <span>If an account exists for <strong className="break-all">{sent.to}</strong>, we have sent a link to reset its password. It works once and expires in 30 minutes. Check your spam folder too.</span>
            </p>
            {sent.link && (
              <p className="rounded-md border border-dashed border-ink/40 bg-ice px-3 py-2 text-sm">
                Development mode: email is not configured, so here is the link. <a className="font-bold underline" href={sent.link}>Open the reset link</a>
              </p>
            )}
            <Button type="button" variant="outline" disabled={wait > 0 || pending} onClick={() => void run(sendLink)}>
              {pending && <Loader2 className="animate-spin" aria-hidden="true" />}
              {wait > 0 ? `Send again in ${wait}s` : "Send the link again"}
            </Button>
            <FormMessage error={error} />
          </motion.div>
        ) : (
          <form onSubmit={submit} aria-labelledby="auth-title" className="grid gap-4">
            {mode === "forgot" && <p className="text-sm text-muted-foreground">Enter the email you signed up with. We will email you a link to choose a new password.</p>}
            {signup && <Field label="Business name" autoComplete="organization" required value={businessName} onChange={(e) => setBusinessName(e.target.value)} />}
            {mode !== "reset" && (
              <Field label="Email" type="email" inputMode="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            )}
            {mode !== "forgot" && (
              <PasswordField
                label={mode === "reset" ? "New password" : "Password"}
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                hint={mode !== "login" ? `At least ${MIN_PASSWORD} characters` : undefined}
                showStrength={mode !== "login"}
              />
            )}
            {mode === "login" && (
              <button type="button" onClick={() => setMode("forgot")} className="-mt-2 justify-self-end rounded-md px-1 text-sm font-semibold underline-offset-4 hover:underline pointer-coarse:min-h-11 pointer-coarse:text-base">
                Forgot password?
              </button>
            )}
            <Button type="submit" disabled={pending} className="w-full">
              {pending && <Loader2 className="animate-spin" aria-hidden="true" />}
              {pending ? "Please wait…" : { login: "Log in", signup: "Sign up", forgot: "Send reset link", reset: "Set new password" }[mode]}
            </Button>
            <FormMessage error={error} />
            {badLink && <Button type="button" variant="outline" onClick={() => { setResetToken(null); setMode("forgot"); }}>Request a new link</Button>}
          </form>
        )}

        <div className="mt-6 grid gap-2 border-t pt-5">
          {mode === "login" || mode === "signup" ? (
            <>
              <p className="text-sm text-muted-foreground">{signup ? "Already have an account?" : "New here?"}</p>
              <Button type="button" variant="outline" className="w-full" onClick={() => setMode(signup ? "login" : "signup")}>
                {signup ? "Log in" : "Create a business"}
              </Button>
            </>
          ) : (
            <Button type="button" variant="outline" className="w-full" onClick={() => { setResetToken(null); setMode("login"); }}>Back to log in</Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
