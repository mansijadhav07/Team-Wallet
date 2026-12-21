import { Check, Copy, Loader2, Mail, Building2, KeyRound } from "lucide-react";
import { type FormEvent, useRef, useState } from "react";
import { toast } from "sonner";
import { request } from "@/api";
import { FormMessage } from "@/components/Field";
import { PasswordField } from "@/components/PasswordField";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useMe } from "@/hooks";
import { copyText } from "@/lib/browser";
import { messageFor } from "@/lib/errors";
import { MIN_PASSWORD } from "@/lib/password";
import { useSession } from "@/session";

export function AccountPage() {
  const me = useMe();
  const { token, replaceToken } = useSession();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [copied, setCopied] = useState(false);
  const busy = useRef(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy.current) return;
    setDone(null);
    if (next.length < MIN_PASSWORD) return setError(`The new password must be at least ${MIN_PASSWORD} characters.`);
    if (next === current) return setError("Choose a new password that is different from the current one.");
    busy.current = true;
    setPending(true);
    setError(null);
    try {
      const r = await request<{ token: string }>("/api/change-password", { method: "POST", token, body: { currentPassword: current, newPassword: next } });
      replaceToken(r.token); // the old token no longer works, this one keeps you signed in
      setCurrent("");
      setNext("");
      setDone("Your password has been changed. Other devices have been signed out.");
      toast.success("Password changed");
    } catch (err) {
      setError(messageFor(err));
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  async function copyId() {
    if (!me.data || !(await copyText(me.data.businessId))) return toast.error("Could not copy. Select the id and copy it by hand.");
    setCopied(true);
    toast.success("Business id copied");
    setTimeout(() => setCopied(false), 1500);
  }

  const rows = [
    { icon: Building2, label: "Business", value: me.data?.businessName },
    { icon: Mail, label: "Email", value: me.data?.email },
  ];

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 sm:gap-6 md:grid-cols-2">
      <Card className="gap-4">
        <CardHeader>
          <CardTitle className="text-base">Your account</CardTitle>
          <CardDescription>The business this login belongs to.</CardDescription>
        </CardHeader>
        <CardContent>
          {me.isError && <p role="alert" className="rounded-md border border-destructive/25 bg-destructive/8 px-3 py-2 text-sm font-medium text-destructive">{messageFor(me.error)}</p>}
          <dl className="grid grid-cols-[minmax(0,1fr)] gap-4">
            {rows.map((r) => (
              <div key={r.label} className="flex items-start gap-3">
                <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-secondary"><r.icon className="size-[18px]" /></span>
                <div className="min-w-0">
                  <dt className="text-xs font-bold text-muted-foreground">{r.label}</dt>
                  <dd className="text-sm font-medium [overflow-wrap:anywhere]">{me.isPending ? <Skeleton className="mt-1 h-5 w-40" /> : r.value}</dd>
                </div>
              </div>
            ))}
            <div className="flex items-start gap-3">
              <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-secondary"><KeyRound className="size-[18px]" /></span>
              <div className="min-w-0 flex-1">
                <dt className="text-xs font-bold text-muted-foreground">Business id</dt>
                <dd className="font-mono text-xs break-all">{me.isPending ? <Skeleton className="mt-1 h-5 w-48" /> : me.data?.businessId}</dd>
                <Button type="button" variant="outline" size="sm" className="mt-2" disabled={!me.data} onClick={copyId}>
                  {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />} {copied ? "Copied" : "Copy id"}
                </Button>
              </div>
            </div>
          </dl>
        </CardContent>
      </Card>

      <Card className="gap-4">
        <CardHeader>
          <CardTitle id="chg" className="text-base">Change password</CardTitle>
          <CardDescription>You will stay signed in here. Every other device is signed out.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} aria-labelledby="chg" className="grid gap-4">
            <PasswordField label="Current password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} />
            <PasswordField label="New password" autoComplete="new-password" required value={next} onChange={(e) => setNext(e.target.value)} hint={`At least ${MIN_PASSWORD} characters`} showStrength />
            <Button type="submit" disabled={pending} className="justify-self-start">
              {pending && <Loader2 className="animate-spin" aria-hidden="true" />}
              {pending ? "Saving…" : "Change password"}
            </Button>
            <FormMessage error={error} success={done} />
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
