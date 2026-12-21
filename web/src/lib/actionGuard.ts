/**
 * One user action = one idempotency key.
 *
 * - A second submit while the first is still in flight is ignored (double-click).
 * - The key is created once and reused if the request failed without any answer (network drop),
 *   so a retry of the same form can never create a second entry.
 * - Once the server has answered (success or refusal) the action is over and the next submit gets a new key.
 * - If the user changed the form after a network failure, it is a different action and gets a new key.
 */
export class ActionGuard {
  private key: string | null = null;
  private signature: string | null = null;
  private busy = false;

  constructor(private readonly makeKey: () => string = defaultKey) {}

  /** Resolves to `{ ran: false }` when ignored because a request is already in flight. */
  async run<T>(signature: string, send: (key: string) => Promise<T>): Promise<{ ran: true; value: T } | { ran: false }> {
    if (this.busy) return { ran: false };
    if (this.key === null || this.signature !== signature) {
      this.key = this.makeKey();
      this.signature = signature;
    }
    this.busy = true;
    try {
      const value = await send(this.key);
      this.key = null;
      return { ran: true, value };
    } catch (err) {
      if (typeof (err as { status?: unknown }).status === "number") this.key = null; // the server answered
      throw err;
    } finally {
      this.busy = false;
    }
  }
}

function defaultKey(): string {
  return globalThis.crypto?.randomUUID?.() ?? `k-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}
