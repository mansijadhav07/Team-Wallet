import { WifiOff } from "lucide-react";
import { useOnline } from "@/lib/useOnline";

/** Tells people when the browser is offline, so a failed action is not a mystery. */
export function OfflineBanner() {
  const online = useOnline();
  if (online) return null;
  return (
    <p role="status" className="sticker fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-50 mx-auto flex max-w-md items-center gap-2 bg-white px-4 py-3 text-sm font-semibold print:hidden">
      <WifiOff className="size-4 shrink-0" aria-hidden="true" /> You are offline. Payments and top-ups will not go through until you reconnect.
    </p>
  );
}
