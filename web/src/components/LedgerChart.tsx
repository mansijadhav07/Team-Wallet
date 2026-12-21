import { Area, AreaChart, CartesianGrid, XAxis } from "recharts";
import type { Entry } from "@/api";
import { type ChartConfig, ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { formatINR } from "@/lib/money";
import { runningNet } from "@/lib/summary";

const config = { net: { label: "Net movement", color: "var(--chart-1)" } } satisfies ChartConfig;

const clock = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hour12: true });

/** Running net movement through the selected day (starts from zero, not from the opening balance). */
export default function LedgerChart({ entries }: { entries: Entry[] }) {
  const data = runningNet(entries).map((p) => ({ seq: p.seq, time: `${clock.format(new Date(p.createdAt))} IST`, net: p.net / 100 }));
  return (
    <figure aria-label="Net movement through the day, one point per entry" className="m-0">
      <ChartContainer config={config} className="h-44 w-full sm:h-52">
        <AreaChart data={data} margin={{ left: 8, right: 8, top: 8 }}>
          <defs>
            <linearGradient id="fillNet" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="var(--color-net)" stopOpacity={0.3} />
              <stop offset="95%" stopColor="var(--color-net)" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="seq" tickLine={false} axisLine={false} tickMargin={8} tickFormatter={(v) => `#${v}`} minTickGap={16} />
          <ChartTooltip
            cursor={false}
            content={
              <ChartTooltipContent
                indicator="line"
                labelFormatter={(_, payload) => String((payload?.[0]?.payload as { time?: string } | undefined)?.time ?? "")}
                formatter={(value) => <span className="font-medium tabular-nums">{formatINR(Math.round(Number(value) * 100))}</span>}
              />
            }
          />
          <Area dataKey="net" type="monotone" stroke="var(--color-net)" strokeWidth={2} fill="url(#fillNet)" isAnimationActive />
        </AreaChart>
      </ChartContainer>
    </figure>
  );
}
