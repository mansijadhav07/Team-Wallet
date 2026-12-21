import { cn } from "@/lib/utils";

/** The Team Wallet logo: a wallet with a card tucked in, on a navy tile. Same artwork as public/favicon.svg. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 64 64" className={cn("size-8 shrink-0", className)}>
      <rect width="64" height="64" rx="15" fill="#1b3a69" />
      <rect x="19" y="13" width="26" height="13" rx="4" fill="#8fb4e3" />
      <rect x="12" y="21" width="40" height="29" rx="8" fill="#fff" />
      <path d="M12 29h40" stroke="#dbe7f5" strokeWidth="3" />
      <rect x="38" y="31" width="17" height="12" rx="6" fill="#bcd3ee" />
      <circle cx="45" cy="37" r="2.6" fill="#1b3a69" />
    </svg>
  );
}
