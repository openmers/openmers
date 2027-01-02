import { Text } from "@openmers/ui"
import { formatMoney } from "../../lib/format"
import { m } from "../../paraglide/messages.js"
import { getLocale } from "../../paraglide/runtime.js"

type DayPoint = { day: string; gross: number }

const dayFormat = new Intl.DateTimeFormat(getLocale(), { dateStyle: "medium", timeZone: "UTC" })
const dayText = (day: string | undefined) =>
  day ? dayFormat.format(new Date(`${day}T00:00Z`)) : "-"

/** Inline SVG bar chart of daily gross; no chart dependency and each bar has a tooltip title. */
export function SalesChart({ currency, days }: { currency: string; days: DayPoint[] }) {
  const max = Math.max(1, ...days.map((point) => point.gross))
  const total = days.reduce((sum, point) => sum + point.gross, 0)
  const width = Math.max(days.length, 1) * 10
  const label = m.daily_revenue_for_from_to_total({
    currency,
    day: dayText(days[0]?.day),
    day2: dayText(days[days.length - 1]?.day),
    total: formatMoney(total, currency),
  })

  return (
    <div className="flex flex-col gap-2">
      <Text size="small" className="text-muted-foreground">
        {m.daily_revenue({ currency })}
      </Text>
      <svg
        role="img"
        aria-label={label}
        viewBox={`0 0 ${width} 100`}
        preserveAspectRatio="none"
        className="h-32 w-full text-chart-1 rtl:-scale-x-100"
      >
        <title>{label}</title>
        {days.map((point, index) => {
          const height = Math.round((point.gross / max) * 100)
          return (
            <rect
              key={point.day}
              x={index * 10 + 2}
              y={100 - height}
              width={6}
              height={height}
              rx={1}
              className="fill-current"
            >
              <title>{`${dayText(point.day)}: ${formatMoney(point.gross, currency)}`}</title>
            </rect>
          )
        })}
      </svg>
      <div className="flex justify-between">
        <Text size="small" className="text-muted-foreground">
          {dayText(days[0]?.day)}
        </Text>
        <Text size="small" className="text-muted-foreground">
          {dayText(days[days.length - 1]?.day)}
        </Text>
      </div>
    </div>
  )
}
