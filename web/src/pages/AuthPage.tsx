import { Clock, Loader2, ShieldCheck, Undo2, Wallet } from "lucide-react";
import { motion } from "motion/react";
import { type FormEvent, useRef, useState } from "react";
import { SITE_NOTE } from "@/App";
import { request } from "@/api";
import { BrandMark } from "@/components/Brand";
import { Field, FormMessage } from "@/components/Field";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { messageFor } from "@/lib/errors";
import { useSession } from "@/session";

const STEPS = [
  { icon: Wallet, title: "Top up", text: "Add money to your balance in rupees and paise." },
  { icon: Clock, title: "Pay", text: "Spend from the balance with an optional note. A payment is refused if the balance is too low." },
  { icon: Undo2, title: "Refund", text: "Return all or part of any payment." },
  { icon: ShieldCheck, title: "Check the ledger", text: "Each day's entries are chained together with SHA-256, so a changed, removed or reordered entry is flagged. You can re-check the chain yourself in your browser, save receipts, export a day as CSV, and print a statement." },
];

const rise = (i: number) => ({ initial: { opacity: 0, y: 14 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.4, delay: 0.08 * i, ease: "easeOut" as const } });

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
    <div className="flex min-h-dvh flex-col">
      <main className="relative flex-1 lg:grid lg:grid-cols-[1.05fr_1fr] lg:grid-rows-[auto_1fr]">
        {/* One continuous brand panel behind the two left-hand sections on large screens. */}
        <div aria-hidden="true" className="brand-surface absolute inset-y-0 left-0 hidden w-[51.2%] lg:block" />

        <section className="brand-surface-mobile safe-x relative px-0 pt-[max(1.75rem,env(safe-area-inset-top))] pb-8 text-primary-foreground lg:col-start-1 lg:row-start-1 lg:pt-16 lg:pb-6 lg:pl-[max(3rem,calc((100vw-64rem)/2))] lg:pr-12">
          <motion.div {...rise(0)} className="flex items-center gap-2.5">
            <BrandMark className="bg-white/15 text-white" />
            <p className="text-[15px] font-semibold tracking-tight">Team Wallet</p>
          </motion.div>
          <motion.h1 {...rise(1)} className="mt-7 text-3xl font-semibold tracking-tight sm:text-4xl lg:mt-14 lg:text-5xl">Team Wallet</motion.h1>
          <motion.p {...rise(2)} className="mt-3 max-w-prose text-[15px] leading-relaxed text-primary-foreground/80 sm:text-base lg:text-lg">
            A prepaid wallet for your business, in Indian rupees. Add money, pay from it, and refund payments, with every movement kept in a ledger that shows if it has been tampered with.
          </motion.p>
        </section>

        <section className="safe-x relative z-10 -mt-4 pb-8 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mt-0 lg:flex lg:items-center lg:justify-center lg:py-16">
          <motion.div {...rise(2)} className="mx-auto w-full max-w-md">
            <Card className="gap-5 shadow-lg shadow-primary/5">
              <CardHeader>
                <CardTitle id="auth-title" className="text-lg">{signup ? "Create your business" : "Log in"}</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={submit} aria-labelledby="auth-title" className="grid gap-4">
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
                  <Button type="submit" disabled={pending} className="w-full">
                    {pending && <Loader2 className="animate-spin" aria-hidden="true" />}
                    {pending ? "Please wait…" : signup ? "Sign up" : "Log in"}
                  </Button>
                  <FormMessage error={error} />
                </form>
                <div className="mt-6 grid gap-2 border-t pt-5">
                  <p className="text-sm text-muted-foreground">{signup ? "Already have an account?" : "New here?"}</p>
                  <Button type="button" variant="outline" className="w-full" onClick={() => { setMode(signup ? "login" : "signup"); setError(null); }}>
                    {signup ? "Log in" : "Create a business"}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        </section>

        <section aria-labelledby="how" className="safe-x relative pb-10 text-foreground lg:col-start-1 lg:row-start-2 lg:pb-16 lg:pl-[max(3rem,calc((100vw-64rem)/2))] lg:pr-12 lg:text-primary-foreground">
          <h2 id="how" className="mb-4 text-sm font-semibold tracking-wide text-muted-foreground uppercase lg:text-primary-foreground/70">How it works</h2>
          <ol className="grid max-w-prose gap-4">
            {STEPS.map((s, i) => (
              <motion.li key={s.title} {...rise(3 + i)} className="flex gap-3">
                <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary lg:bg-white/12 lg:text-white">
                  <s.icon className="size-[18px]" />
                </span>
                <p className="text-sm leading-relaxed text-muted-foreground lg:text-primary-foreground/80">
                  <strong className="font-semibold text-foreground lg:text-white">{s.title}.</strong> {s.text}
                </p>
              </motion.li>
            ))}
          </ol>
        </section>
      </main>
      <footer className="safe-x safe-bottom border-t bg-background py-4 text-[13px] text-muted-foreground">
        <p className="mx-auto max-w-5xl">{SITE_NOTE}</p>
      </footer>
    </div>
  );
}
