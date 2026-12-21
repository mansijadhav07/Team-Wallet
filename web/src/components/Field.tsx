import { AnimatePresence, motion } from "motion/react";
import { CircleAlert, CircleCheck } from "lucide-react";
import { type InputHTMLAttributes, useId } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint?: string;
  /** Short symbol shown inside the input, such as the rupee sign. Decorative only. */
  prefix?: string;
}

/** A label that is always connected to its input. */
export function Field({ label, hint, prefix, className, ...input }: FieldProps) {
  const id = useId();
  return (
    <div className="grid min-w-0 gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        {prefix && (
          <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-muted-foreground">
            {prefix}
          </span>
        )}
        <Input id={id} aria-describedby={hint ? `${id}-hint` : undefined} className={cn(prefix && "pl-7", className)} {...input} />
      </div>
      {hint && <p id={`${id}-hint`} className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** Errors are announced to screen readers and sit right under the form that caused them. */
export function FormMessage({ error, success }: { error?: string | null; success?: string | null }) {
  return (
    <div aria-live="polite">
      <AnimatePresence initial={false}>
        {error && (
          <motion.p key="e" role="alert" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}
            className="mt-3 flex items-start gap-2 rounded-md border border-destructive/25 bg-destructive/8 px-3 py-2 text-sm font-medium text-destructive">
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </motion.p>
        )}
        {success && (
          <motion.p key="s" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}
            className="mt-3 flex items-start gap-2 rounded-md border border-success/25 bg-success/8 px-3 py-2 text-sm font-medium text-success">
            <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>{success}</span>
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}
