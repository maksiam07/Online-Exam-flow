"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatDuration } from "@/lib/domain/timing";

export type BarDatum = { label: string; value: number; detail?: string };

/** Formats are named (not functions) so a Server Component can choose one. */
export type BarFormat = "count" | "seconds";

const FORMATTERS: Record<BarFormat, (value: number) => string> = {
  count: (value) => String(value),
  seconds: (value) => formatDuration(value * 1000),
};

/** Round axis steps for durations (in seconds): 10 s, 15 s, 30 s, 1 min, 2 min, 5 min… */
const SECOND_STEPS = [10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600];

export function secondTicks(max: number): number[] {
  const step = SECOND_STEPS.find((s) => max / s <= 5) ?? 3600;
  const top = Math.max(step, Math.ceil(max / step) * step);
  return Array.from({ length: top / step + 1 }, (_, i) => i * step);
}

function shortSeconds(value: number): string {
  return value > 0 && value % 60 === 0 ? `${value / 60} min` : `${value} s`;
}

/**
 * A single-series bar chart in the app's primary colour. One series, so no legend: the
 * surrounding figure caption names it. Thin rounded bars with a gap, a recessive grid and a
 * per-bar tooltip; values are also available as a table next to every chart.
 */
export default function SimpleBarChart({
  data,
  valueLabel,
  format = "count",
  height = 240,
}: {
  data: BarDatum[];
  valueLabel: string;
  format?: BarFormat;
  height?: number;
}) {
  const formatValue = FORMATTERS[format];
  const ticks =
    format === "seconds" ? secondTicks(Math.max(0, ...data.map((d) => d.value))) : undefined;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart
        accessibilityLayer={false}
        data={data}
        margin={{ top: 8, right: 8, bottom: 0, left: -8 }}
        barCategoryGap="18%"
      >
        <CartesianGrid vertical={false} stroke="var(--border)" />
        <XAxis
          dataKey="label"
          tickLine={false}
          axisLine={{ stroke: "var(--border)" }}
          tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
          interval="preserveStartEnd"
        />
        <YAxis
          allowDecimals={false}
          tickLine={false}
          axisLine={false}
          width={format === "seconds" ? 52 : 36}
          ticks={ticks}
          domain={ticks ? [0, ticks[ticks.length - 1]!] : undefined}
          tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
          tickFormatter={(v: number) => (format === "seconds" ? shortSeconds(v) : formatValue(v))}
        />
        <Tooltip
          cursor={{ fill: "var(--muted)", opacity: 0.5 }}
          content={({ active, payload }) => {
            const datum = payload?.[0]?.payload as BarDatum | undefined;
            if (!active || !datum) return null;
            return (
              <div className="rounded-md border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md">
                <p className="font-medium">{datum.detail ?? datum.label}</p>
                <p className="text-muted-foreground">
                  {valueLabel}:{" "}
                  <span className="font-medium text-foreground tabular-nums">
                    {formatValue(datum.value)}
                  </span>
                </p>
              </div>
            );
          }}
        />
        <Bar
          dataKey="value"
          fill="var(--chart-1)"
          radius={[4, 4, 0, 0]}
          maxBarSize={48}
          isAnimationActive={false}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}
