import type { Config } from "../config.js";

export interface Mail {
  to: string;
  subject: string;
  text: string;
}
export type Mailer = (mail: Mail) => Promise<void>;

/**
 * Sends through Resend's HTTP API when RESEND_API_KEY is set. Without it nothing is sent, and the mail
 * is only printed to the log when RESET_DEBUG_LINK=true (local development). A delivery failure is
 * logged and swallowed, so the caller's response never reveals whether an address has an account.
 */
export function createMailer(config: Config, log: { info(o: unknown, m?: string): void; error(o: unknown, m?: string): void }): Mailer {
  return async (mail) => {
    if (!config.resendApiKey) {
      if (config.resetDebugLink) log.info({ to: mail.to, subject: mail.subject, text: mail.text }, "mail not sent (no RESEND_API_KEY)");
      else log.info({ subject: mail.subject }, "mail not sent (no RESEND_API_KEY)");
      return;
    }
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${config.resendApiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from: config.mailFrom, to: [mail.to], subject: mail.subject, text: mail.text }),
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) log.error({ status: res.status }, "mail provider rejected the message");
    } catch (err) {
      log.error({ err }, "mail send failed");
    }
  };
}
