import { ApiError } from "../api";

const MESSAGES: Record<string, string> = {
  VALIDATION: "Please check the details you entered and try again.",
  UNAUTHENTICATED: "Your session has ended. Please log in again.",
  INVALID_CREDENTIALS: "Email or password is incorrect.",
  EMAIL_TAKEN: "An account with this email already exists. Try logging in.",
  NOT_FOUND: "We could not find that item.",
  INSUFFICIENT_FUNDS: "Not enough balance for this payment",
  REFUND_EXCEEDS_SPEND: "This refund is larger than what is left to refund on that payment",
  IDEMPOTENCY_MISMATCH: "That request was already sent with different details. Please submit the form again.",
  INTERNAL: "Something went wrong on our side. Please try again.",
};

/** Plain-words message for any failure, shown next to the form that caused it. */
export function messageFor(err: unknown): string {
  if (err instanceof ApiError) return MESSAGES[err.code] ?? err.detail;
  return "Could not reach the server. Check your connection and try again.";
}
