import { ArrowDownLeft, ArrowUpRight, Clock, Loader2, ShieldCheck, Undo2, Wallet } from "lucide-react";
import { animate, motion, useInView, useReducedMotion } from "motion/react";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { SITE_NOTE } from "@/App";
import { request } from "@/api";
import { BrandMark } from "@/components/Brand";
import { Field, FormMessage } from "@/components/Field";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { messageFor } from "@/lib/errors";
import { useSession } from "@/session";

const STEPS = [
  { icon: Wallet, title: "Top up", color: "bg-sky", text: "Add money to your balance in rupees and paise. Every amount is a whole number of paise, so there is never a rounding error.", demo: ["+₹50,000.00", "Balance ₹50,000.00"] },
  { icon: Clock, title: "Pay", color: "bg-coral", text: "Spend from the balance with an optional note. A payment is refused if the balance is too low, even when many arrive at once.", demo: ["-₹1,250.50", "Office supplies"] },
  { icon: Undo2, title: "Refund", color: "bg-sun", text: "Return all or part of any payment. The total refunded can never go above what was paid.", demo: ["+₹250.00", "Refund of a payment"] },
  { icon: ShieldCheck, title: "Check the ledger", color: "bg-pink", text: "Each day's entries are chained together with SHA-256, so a changed, removed or reordered entry is flagged. You can re-check the chain yourself in your browser, save receipts, export a day as CSV, and print a statement.", demo: ["Chain intact", "4 of 4 digests match"] },
];

const PILLS = ["Whole paise only", "SHA-256 chained ledger", "Safe to retry payments", "Days in IST", "Each business sees only its own data", "Re-check it in your browser", "Receipts and CSV export", "Refund any part of a payment"];

const FACTS = [
  { to: 10000000, label: "paise, the largest single entry", format: (n: number) => Math.round(n).toLocaleString("en-IN") },
  { to: 0, label: "floating point numbers in any amount", format: (n: number) => String(Math.round(n)) },
  { to: 256, label: "bit digest on every entry", format: (n: number) => String(Math.round(n)) },
  { to: 1, label: "ledger per business per IST day", format: (n: number) => String(Math.round(n)) },
];

const rise = (i: number) => ({ initial: { opacity: 0, y: 14 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.4, delay: 0.08 * i, ease: "easeOut" as const } });

/** Counts up once when scrolled into view. The final value is always in the text for screen readers. */
function CountUp({ to, format }: { to: number; format: (n: number) => string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const seen = useInView(ref, { once: true, margin: "-10% 0px" });
  const reduce = useReducedMotion();
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!seen || reduce) { el.textContent = format(seen || reduce ? to : 0); return; }
    const c = animate(0, to, { duration: 1.4, ease: "easeOut", onUpdate: (v) => { el.textContent = format(v); } });
    return () => c.stop();
  }, [seen, reduce, to, format]);
  return <span ref={ref} className="tabular-nums">{format(reduce ? to : 0)}</span>;
}

function Sticker({ className, tilt, delay, children }: { className: string; tilt: number; delay: number; children: React.ReactNode }) {
  return (
    <div aria-hidden="true" style={{ ["--tilt" as string]: `${tilt}deg`, animationDelay: `${delay}s` }} className={`sticker animate-bob px-4 py-3 ${className}`}>
      {children}
    </div>
  );
}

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
    <div className="flex min-h-dvh flex-col overflow-x-clip">
      <header className="safe-top fixed inset-x-0 top-0 z-40 px-3 pt-3">
        <nav aria-label="Main" className="sticker mx-auto flex h-14 w-full max-w-[1120px] items-center justify-between gap-3 bg-white pr-2 pl-3 sm:h-16 sm:pl-4">
          <a href="#top" className="flex items-center gap-2.5">
            <BrandMark />
            <span className="font-display text-base font-bold tracking-tight">Team Wallet</span>
          </a>
          <div className="hidden items-center gap-1 text-sm font-semibold md:flex">
            <a className="rounded-[10px] px-3 py-2 hover:bg-sun/60" href="#how-it-works">How it works</a>
            <a className="rounded-[10px] px-3 py-2 hover:bg-sun/60" href="#proof">Why you can trust it</a>
          </div>
          <a href="#auth" className="inline-flex h-10 items-center rounded-[10px] border-[1.5px] border-[var(--line)] bg-gold px-4 text-sm font-bold shadow-lift pointer-coarse:h-11 pointer-coarse:text-base">
            {signup ? "Sign up below" : "Sign in below"}
          </a>
        </nav>
      </header>

      <main id="top" className="flex-1">
        <section className="dots relative px-0 pt-[calc(env(safe-area-inset-top)+6rem)] pb-12 lg:pt-[calc(env(safe-area-inset-top)+8rem)] lg:pb-20">
          <div aria-hidden="true" className="animate-morph pointer-events-none absolute top-24 -right-24 size-[26rem] bg-sky/60 lg:top-16 lg:right-[4%] lg:size-[34rem]" />
          <div aria-hidden="true" className="animate-morph pointer-events-none absolute bottom-0 -left-20 size-72 bg-sun/70 [animation-delay:-4s]" />
          <div className="safe-x relative mx-auto grid w-full max-w-[1120px] items-center gap-10 lg:grid-cols-[1.15fr_1fr] lg:gap-14">
            <div>
              <motion.p {...rise(0)} className="sticker inline-flex items-center gap-2 bg-white px-3 py-1.5 text-[13px] font-bold">
                <span className="size-2 rounded-full bg-[var(--success)]" aria-hidden="true" /> Prepaid wallet for Indian businesses
              </motion.p>
              <motion.h1 {...rise(1)} className="mt-5 text-[clamp(2.4rem,6.2vw,4.9rem)] leading-[0.96] font-extrabold tracking-[-0.045em]">
                Every rupee,<br /><span className="relative inline-block"><span className="relative z-10">on the record.</span><span aria-hidden="true" className="absolute inset-x-0 bottom-[0.08em] z-0 h-[0.34em] -skew-x-6 rounded-sm bg-gold/80" /></span>
              </motion.h1>
              <motion.p {...rise(2)} className="mt-5 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
                Team Wallet is a prepaid wallet for your business, in Indian rupees. Add money, pay from it, and refund payments, with every movement kept in a ledger that shows if it has been tampered with.
              </motion.p>
              <div aria-hidden="true" className="mt-8 hidden gap-3 sm:grid sm:grid-cols-2 lg:max-w-lg">
                <Sticker className="bg-sky" tilt={-2} delay={0}><p className="flex items-center gap-2 text-xs font-bold"><ArrowDownLeft className="size-4" /> Top-up</p><p className="font-display text-xl font-extrabold tabular-nums">+₹50,000.00</p></Sticker>
                <Sticker className="bg-coral" tilt={2} delay={0.6}><p className="flex items-center gap-2 text-xs font-bold"><ArrowUpRight className="size-4" /> Payment</p><p className="font-display text-xl font-extrabold tabular-nums">-₹1,250.50</p></Sticker>
                <Sticker className="bg-sun" tilt={1.5} delay={1.2}><p className="flex items-center gap-2 text-xs font-bold"><Undo2 className="size-4" /> Refund</p><p className="font-display text-xl font-extrabold tabular-nums">+₹250.00</p></Sticker>
                <Sticker className="bg-pink" tilt={-1.5} delay={1.8}><p className="flex items-center gap-2 text-xs font-bold"><ShieldCheck className="size-4" /> Ledger</p><p className="font-display text-xl font-extrabold">Verified</p></Sticker>
              </div>
            </div>

            <motion.div {...rise(2)} id="auth" className="scroll-mt-24">
              <Card className="gap-5 bg-white">
                <CardHeader>
                  <CardTitle id="auth-title" className="font-display text-xl font-extrabold">{signup ? "Create your business" : "Log in"}</CardTitle>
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
          </div>
        </section>

        <div aria-hidden="true" className="overflow-hidden border-y-[1.5px] border-[var(--line)] bg-ink py-3 text-white">
          <div className="animate-marquee flex w-max gap-3.5">
            {[...PILLS, ...PILLS].map((t, i) => (
              <span key={i} className="inline-flex items-center gap-3.5 text-sm font-bold whitespace-nowrap">{t}<span className="size-1.5 rounded-full bg-gold" /></span>
            ))}
          </div>
        </div>

        <section aria-labelledby="how" id="how-it-works" className="safe-x mx-auto w-full max-w-[1120px] scroll-mt-24 py-14 lg:py-20">
          <h2 id="how" className="max-w-2xl text-[clamp(1.9rem,4.2vw,3.4rem)] leading-[1] font-extrabold tracking-[-0.04em]">Four steps from an empty balance to a proven ledger</h2>
          <ol className="mt-8 grid gap-5 md:gap-6">
            {STEPS.map((st, i) => (
              <motion.li
                key={st.title}
                initial={{ opacity: 0, y: 28 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-60px" }}
                transition={{ duration: 0.45, ease: "easeOut" }}
                style={{ top: `calc(6rem + ${i * 14}px)` }}
                className={`sticker ${st.color} grid items-center gap-6 p-6 sm:p-9 md:sticky md:grid-cols-[1.1fr_0.9fr]`}
              >
                <div>
                  <p className="font-display text-sm font-extrabold tracking-wide uppercase">Step {i + 1}</p>
                  <p className="mt-2 flex items-center gap-3 font-display text-2xl font-extrabold sm:text-3xl"><st.icon className="size-7" aria-hidden="true" />{st.title}</p>
                  <p className="mt-3 max-w-prose text-[15px] leading-relaxed sm:text-base">{st.text}</p>
                </div>
                <div aria-hidden="true" className="grid gap-2 rounded-[12px] border-[1.5px] border-[var(--line)] bg-white/80 p-4">
                  <p className="font-display text-xl font-extrabold tabular-nums">{st.demo[0]}</p>
                  <p className="text-sm text-muted-foreground">{st.demo[1]}</p>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-ink/10"><motion.div initial={{ width: 0 }} whileInView={{ width: `${40 + i * 20}%` }} viewport={{ once: true }} transition={{ duration: 0.9, delay: 0.2 }} className="h-full rounded-full bg-ink" /></div>
                </div>
              </motion.li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="proof-title" id="proof" className="border-y-[1.5px] border-[var(--line)] bg-white/60 py-14 lg:py-20">
          <div className="safe-x mx-auto w-full max-w-[1120px]">
            <h2 id="proof-title" className="max-w-2xl text-[clamp(1.9rem,4.2vw,3.4rem)] leading-[1] font-extrabold tracking-[-0.04em]">Built so you do not have to take our word for it</h2>
            <dl className="mt-8 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
              {FACTS.map((f, i) => (
                <div key={f.label} className={`sticker flex flex-col p-4 sm:p-6 ${i === 0 ? "col-span-2 lg:col-span-1" : ""} ${["bg-sky", "bg-coral", "bg-sun", "bg-pink"][i]}`}>
                  <dt className="order-2 mt-1 text-[13px] leading-snug font-semibold sm:text-sm">{f.label}</dt>
                  <dd className="font-display text-[clamp(1.5rem,2.9vw,2.4rem)] leading-none whitespace-nowrap font-extrabold tracking-tight"><CountUp to={f.to} format={f.format} /></dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
      </main>
      <footer className="safe-x safe-bottom py-5 text-[13px] text-muted-foreground">
        <p className="mx-auto max-w-[1120px]">{SITE_NOTE}</p>
      </footer>
    </div>
  );
}
