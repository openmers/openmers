import { formatMoney, Metric, MetricLabel, MetricsBar, MetricValue } from "@openmers/ui"
import { formatPercent } from "../../lib/format"
import { m } from "../../paraglide/messages.js"
import type { Automation } from "./triggers"

type Figures = Automation["figures"]

export const salesText = ({ sales }: Figures) =>
  sales.length === 0
    ? "–"
    : sales.map(({ currency, amount }) => formatMoney(amount, currency)).join(", ")

export const rateText = (part: number, whole: number) =>
  whole === 0 ? "–" : formatPercent((part / whole) * 100)

/** What messages brought in the last 30 days. */
export function FiguresBar({ figures }: { figures: Figures }) {
  const { sent, clicks, orders } = figures
  const metrics = [
    { label: m.sent(), value: String(sent) },
    { label: m.aut_click_rate(), value: rateText(clicks, sent) },
    { label: m.orders(), value: String(orders) },
    { label: m.conversion(), value: rateText(orders, sent) },
    { label: m.aut_sales(), value: salesText(figures) },
  ]
  return (
    <MetricsBar aria-label={m.last_30_days()}>
      {metrics.map(({ label, value }) => (
        <Metric key={label}>
          <MetricLabel>{label}</MetricLabel>
          <MetricValue>{value}</MetricValue>
        </Metric>
      ))}
    </MetricsBar>
  )
}
