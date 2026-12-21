const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/** Today's date in India (YYYY-MM-DD), whatever time zone the browser is in. */
export function istToday(now: number = Date.now()): string {
  return new Date(now + IST_OFFSET_MS).toISOString().slice(0, 10);
}

const fmt = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "medium" });

/** An ISO instant shown in IST. */
export function formatIST(iso: string): string {
  return `${fmt.format(new Date(iso))} IST`;
}

/** Moves a YYYY-MM-DD day by whole days (calendar arithmetic in UTC, so no daylight-saving surprises). */
export function shiftDay(day: string, delta: number): string {
  const d = new Date(`${day}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}
