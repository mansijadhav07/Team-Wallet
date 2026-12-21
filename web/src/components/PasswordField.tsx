import { type InputHTMLAttributes, useId, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { passwordStrength } from "@/lib/password";
import { cn } from "@/lib/utils";

interface Props extends Omit<InputHTMLAttributes<HTMLInputElement>, "type"> {
  label: string;
  hint?: string;
  /** Shows the strength bar under the field (for choosing a new password). */
  showStrength?: boolean;
}

const BAR = ["", "bg-destructive", "bg-amber-500", "bg-sky-600", "bg-success"];

/**
 * A password input with a Show/Hide button and a Caps Lock warning. The button is named by its text,
 * not by an aria-label, so the input stays the only thing labelled exactly "Password".
 */
export function PasswordField({ label, hint, showStrength, className, value, ...input }: Props) {
  const id = useId();
  const [shown, setShown] = useState(false);
  const [caps, setCaps] = useState(false);
  const s = passwordStrength(String(value ?? ""));
  const describedBy = [hint && `${id}-hint`, showStrength && `${id}-meter`].filter(Boolean).join(" ") || undefined;

  return (
    <div className="grid min-w-0 gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <Input
          id={id}
          type={shown ? "text" : "password"}
          value={value}
          aria-describedby={describedBy}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          className={cn("pr-16 pointer-coarse:pr-[4.25rem]", className)}
          onKeyUp={(e) => setCaps(e.getModifierState?.("CapsLock") ?? false)}
          onBlur={() => setCaps(false)}
          {...input}
        />
        <button
          type="button"
          aria-pressed={shown}
          onClick={() => setShown((v) => !v)}
          className="absolute top-1/2 right-1 -translate-y-1/2 rounded-md px-2 text-xs font-bold text-primary hover:bg-ice h-7 pointer-coarse:h-11 pointer-coarse:min-w-14 pointer-coarse:text-sm"
        >
          {shown ? "Hide" : "Show"}<span className="sr-only"> password</span>
        </button>
      </div>
      {caps && <p role="status" className="text-xs font-semibold text-amber-700">Caps Lock is on.</p>}
      {hint && <p id={`${id}-hint`} className="text-xs text-muted-foreground">{hint}</p>}
      {showStrength && (
        <div id={`${id}-meter`} className="flex items-center gap-2" aria-live="polite">
          <div aria-hidden="true" className="grid flex-1 grid-cols-4 gap-1">
            {[1, 2, 3, 4].map((n) => <span key={n} className={cn("h-1.5 rounded-full bg-ink/10 transition-colors", s.score >= n && BAR[s.score])} />)}
          </div>
          <span className="w-16 text-right text-xs font-semibold text-muted-foreground">{s.label ? `${s.label}` : "\u00a0"}</span>
        </div>
      )}
    </div>
  );
}
