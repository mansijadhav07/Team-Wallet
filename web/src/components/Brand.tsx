import { cn } from "@/lib/utils";

/** The Team Wallet mark: a navy square with the initials. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <span aria-hidden="true" className={cn("inline-flex size-8 items-center justify-center rounded-lg bg-primary text-[13px] font-bold tracking-tight text-primary-foreground", className)}>
      TW
    </span>
  );
}
