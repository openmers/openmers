import { ArrowDownRight, ArrowUpRight } from "lucide-react"
import { Slot } from "radix-ui"
import type * as React from "react"
import { m } from "../../paraglide/messages.js"
import { cn } from "../../utils/cn"

function MetricsBar({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="metrics-bar"
      className={cn("no-scrollbar flex w-full items-stretch overflow-x-auto py-1", className)}
      {...props}
    />
  )
}

/** Leading control, usually the date range the metrics describe. */
function MetricsBarFilter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="metrics-bar-filter"
      className={cn("flex shrink-0 items-center border-e border-divider pe-3", className)}
      {...props}
    />
  )
}

function Metric({
  className,
  asChild,
  ...props
}: React.ComponentProps<"div"> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "div"
  return (
    <Comp
      data-slot="metric"
      className={cn(
        "squircle grid min-w-max flex-1 grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1 rounded-(--radius-card) px-4 py-1.5 text-start outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring focus-visible:outline-solid [a]:hover:bg-muted [button]:hover:bg-muted",
        className,
      )}
      {...props}
    />
  )
}

function MetricLabel({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="metric-label"
      className={cn("col-span-2 text-sm whitespace-nowrap text-subtle", className)}
      {...props}
    />
  )
}

function MetricValue({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="metric-value"
      className={cn("text-sm font-semibold whitespace-nowrap tabular-nums", className)}
      {...props}
    />
  )
}

/** Change against the previous period. The sign carries the meaning, not colour alone. */
function MetricTrend({
  className,
  value,
  invert = false,
  ...props
}: Omit<React.ComponentProps<"span">, "children"> & {
  value: number
  /** Set when a decrease is the good outcome, such as refunds. */
  invert?: boolean
}) {
  const good = invert ? value < 0 : value > 0
  return (
    <span
      data-slot="metric-trend"
      className={cn(
        "inline-flex items-center gap-0.5 text-xs font-medium whitespace-nowrap tabular-nums",
        good ? "text-positive" : "text-muted-foreground",
        className,
      )}
      {...props}
    >
      {value > 0 && <ArrowUpRight aria-hidden strokeWidth={3} className="size-3" />}
      {value < 0 && <ArrowDownRight aria-hidden strokeWidth={3} className="size-3" />}
      {value !== 0 && <span className="sr-only">{value > 0 ? m.trend_up() : m.trend_down()} </span>}
      {Math.abs(value)}%
    </span>
  )
}

/**
 * A small trend line, 48×16 unless you size it. It stretches to any width.
 * Decorative: pair it with a MetricValue.
 */
function Sparkline({
  className,
  data,
  comparison = [],
  ...props
}: Omit<React.ComponentProps<"svg">, "data"> & {
  data: number[]
  /** The period before, drawn as dots. */
  comparison?: number[]
}) {
  const all = [...data, ...comparison]
  const min = Math.min(...all)
  const span = Math.max(...all) - min || 1
  const height = (value: number) => (14 - ((value - min) / span) * 12).toFixed(1)
  // Flat at every point, with an even curve between them.
  const path = (values: number[]) =>
    values
      .map((value, i) => {
        const step = 46 / Math.max(values.length - 1, 1)
        const x = 1 + i * step
        const y = height(value)
        const middle = (x - step / 2).toFixed(1)
        return i === 0
          ? `M${x},${y}`
          : `C${middle},${height(values[i - 1] ?? value)} ${middle},${y} ${x.toFixed(1)},${y}`
      })
      .join("")
  const line = {
    fill: "none",
    strokeLinecap: "round",
    strokeLinejoin: "round",
    vectorEffect: "non-scaling-stroke",
  } as const
  return (
    <svg
      data-slot="sparkline"
      aria-hidden
      viewBox="0 0 48 16"
      preserveAspectRatio="none"
      className={cn("h-4 w-12 text-chart-1", className)}
      {...props}
    >
      {comparison.length > 0 && (
        <path
          {...line}
          d={path(comparison)}
          stroke="var(--chart-comparison)"
          strokeWidth="1.5"
          strokeDasharray="0.1 3.5"
        />
      )}
      <path {...line} d={path(data)} stroke="currentColor" strokeWidth="1.75" />
    </svg>
  )
}

export { Metric, MetricLabel, MetricsBar, MetricsBarFilter, MetricTrend, MetricValue, Sparkline }
