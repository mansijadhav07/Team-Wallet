import { ArrowDownLeft, ArrowUpRight, Undo2 } from "lucide-react";
import type { Entry } from "@/api";
import { cn } from "@/lib/utils";

export const ENTRY_LABEL: Record<Entry["type"], string> = { TOPUP: "Top-up", SPEND: "Payment", REFUND: "Refund" };

const STYLE: Record<Entry["type"], string> = {
  TOPUP: "bg-success/12 text-success",
  SPEND: "bg-destructive/10 text-destructive",
  REFUND: "bg-primary/10 text-primary",
};

export function EntryIcon({ type, className }: { type: Entry["type"]; className?: string }) {
  const Icon = type === "TOPUP" ? ArrowDownLeft : type === "SPEND" ? ArrowUpRight : Undo2;
  return (
    <span aria-hidden="true" className={cn("flex size-9 shrink-0 items-center justify-center rounded-full", STYLE[type], className)}>
      <Icon className="size-4" />
    </span>
  );
}

export const AMOUNT_COLOR: Record<Entry["type"], string> = { TOPUP: "text-success", SPEND: "text-destructive", REFUND: "text-primary" };
