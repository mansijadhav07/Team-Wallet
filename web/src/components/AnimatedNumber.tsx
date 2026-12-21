import { animate, useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";
import { formatINR } from "@/lib/money";

/**
 * Counts up to an amount in rupees. Screen readers get the final value in a visually hidden span,
 * so they never hear the intermediate numbers. With reduced motion the value appears at once.
 */
export function AnimatedNumber({ paise, className }: { paise: number; className?: string }) {
  const reduce = useReducedMotion();
  const shown = useRef<HTMLSpanElement>(null);
  const from = useRef(0);

  useEffect(() => {
    const el = shown.current;
    if (!el) return;
    if (reduce) {
      el.textContent = formatINR(paise);
      from.current = paise;
      return;
    }
    const controls = animate(from.current, paise, {
      duration: 0.7,
      ease: "easeOut",
      onUpdate: (v) => { el.textContent = formatINR(Math.round(v)); from.current = v; },
      onComplete: () => { el.textContent = formatINR(paise); from.current = paise; },
    });
    return () => controls.stop();
  }, [paise, reduce]);

  return (
    <span className={className}>
      <span className="sr-only">{formatINR(paise)}</span>
      <span aria-hidden="true" ref={shown} />
    </span>
  );
}
