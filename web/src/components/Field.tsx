import { type InputHTMLAttributes, useId } from "react";

/** A label that is always connected to its input. */
export function Field({ label, hint, ...input }: { label: string; hint?: string } & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} aria-describedby={hint ? `${id}-hint` : undefined} {...input} />
      {hint && <small id={`${id}-hint`}>{hint}</small>}
    </div>
  );
}

/** Errors are announced to screen readers and sit right under the form that caused them. */
export function FormMessage({ error, success }: { error?: string | null; success?: string | null }) {
  return (
    <div aria-live="polite" className="messages">
      {error && <p role="alert" className="msg msg-error">{error}</p>}
      {success && <p className="msg msg-ok">{success}</p>}
    </div>
  );
}
