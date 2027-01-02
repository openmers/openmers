import { Money, Text } from "@openmers/ui"
import type { ReactNode } from "react"
import { formatPercent } from "../../lib/format"
import { m } from "../../paraglide/messages.js"
import { averageOrderValue, changeLabel, percentChange, refundRate } from "./reportMath"

type Totals = { orderCount: number; gross: number; refundedAmount: number }

function StatCard({
  label,
  value,
  change,
}: {
  label: string
  value: ReactNode
  change: number | null
}) {
  const labelText = changeLabel(change)
  return (
    <div className="flex flex-col gap-1 rounded-lg border border-border bg-background p-4">
      <Text size="small" className="text-muted-foreground">
        {label}
      </Text>
      <Text weight="plus" className="text-xl tabular-nums">
        {value}
      </Text>
      {labelText ? (
        <Text size="small" className="text-muted-foreground">
          {m.vs_previous({ labelText })}
        </Text>
      ) : null}
    </div>
  )
}

/** Four summary cards for one currency; every delta compares the equal-length previous period. */
export function StatCards({
  currency,
  current,
  previous,
}: {
  currency: string
  current: Totals
  previous: Totals
}) {
  const currentAverage = averageOrderValue(current.gross, current.orderCount)
  const previousAverage = averageOrderValue(previous.gross, previous.orderCount)
  const currentRate = refundRate(current.refundedAmount, current.gross)
  const previousRate = refundRate(previous.refundedAmount, previous.gross)

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <StatCard
        label={m.revenue()}
        value={<Money amount={current.gross} currency={currency} />}
        change={percentChange(current.gross, previous.gross)}
      />
      <StatCard
        label={m.orders()}
        value={current.orderCount}
        change={percentChange(current.orderCount, previous.orderCount)}
      />
      <StatCard
        label={m.average_basket()}
        value={
          currentAverage === null ? "—" : <Money amount={currentAverage} currency={currency} />
        }
        change={
          currentAverage === null || previousAverage === null
            ? null
            : percentChange(currentAverage, previousAverage)
        }
      />
      <StatCard
        label={m.refund_rate()}
        value={formatPercent(currentRate)}
        change={percentChange(currentRate, previousRate)}
      />
    </div>
  )
}
