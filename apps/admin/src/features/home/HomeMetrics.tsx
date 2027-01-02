import {
  Metric,
  MetricLabel,
  MetricsBar,
  MetricsBarFilter,
  MetricTrend,
  MetricValue,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Sparkline,
} from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { useState } from "react"
import { rpc } from "../../lib/api"
import { formatMoney, formatPercent } from "../../lib/format"
import { meQuery } from "../../lib/session"
import { useChannelCurrency } from "../../lib/useChannelCurrency"
import { m } from "../../paraglide/messages.js"
import { LIVE_REFRESH_MS } from "../dashboard/LiveCard"
import { PRESETS } from "../dashboard/RangeSelector"
import {
  dayInTimeZone,
  daysOf,
  percentChange,
  type RangePreset,
  rangeForPreset,
} from "../dashboard/reportMath"

const rate = (part: number, all: number) => (all === 0 ? 0 : (part / all) * 100)

/** The numbers of a period in one row, each with its course and the change; they open the reports. */
export function HomeMetrics() {
  const { data: me } = useQuery(meQuery())
  const [preset, setPreset] = useState<RangePreset>("last30")
  const today = dayInTimeZone(Date.now(), me?.timezone ?? "UTC")
  const range = rangeForPreset(preset, today, { from: today, to: today })
  const mainCurrency = useChannelCurrency()
  const overview = useQuery(rpc.admin.reports.overview.queryOptions({ input: range }))
  const visits = useQuery(rpc.admin.reports.visits.queryOptions({ input: range }))
  const live = useQuery({
    ...rpc.admin.reports.live.queryOptions({ input: {} }),
    refetchInterval: LIVE_REFRESH_MS,
  })

  const currencies = overview.data?.currencies ?? []
  const sales = currencies.find((row) => row.currency === mainCurrency) ?? currencies[0]
  const currency = sales?.currency ?? mainCurrency
  const days = daysOf(range)
  const salesByDay = new Map(sales?.days.map((day) => [day.day, day]))
  const visitsByDay = new Map(visits.data?.days.map((day) => [day.day, day]))
  const now = visits.data?.current
  const before = visits.data?.previous
  const conversion = now ? rate(now.ordered, now.visitors) : 0
  const count = (value: number) => value.toLocaleString()

  const metrics = [
    {
      label: m.visitors(),
      value: now && count(now.visitors),
      change: now && before ? percentChange(now.visitors, before.visitors) : null,
      course: days.map((day) => visitsByDay.get(day)?.visitors ?? 0),
    },
    {
      label: m.total_sales(),
      value: overview.data && (currency ? formatMoney(sales?.current.gross ?? 0, currency) : "0"),
      change: sales ? percentChange(sales.current.gross, sales.previous.gross) : null,
      course: days.map((day) => salesByDay.get(day)?.gross ?? 0),
    },
    {
      label: m.orders(),
      value: overview.data && count(sales?.current.orderCount ?? 0),
      change: sales ? percentChange(sales.current.orderCount, sales.previous.orderCount) : null,
      course: days.map((day) => salesByDay.get(day)?.orderCount ?? 0),
    },
    {
      label: m.conversion(),
      value: now && formatPercent(conversion),
      change: before ? percentChange(conversion, rate(before.ordered, before.visitors)) : null,
      course: days.map((day) => {
        const visit = visitsByDay.get(day)
        return rate(visit?.ordered ?? 0, visit?.visitors ?? 0)
      }),
    },
  ]

  return (
    <MetricsBar>
      <MetricsBarFilter>
        <Select value={preset} onValueChange={(value) => setPreset(value as RangePreset)}>
          <SelectTrigger
            aria-label={m.date_range()}
            className="w-auto bg-transparent shadow-none dark:bg-transparent"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PRESETS.filter(({ value }) => value !== "custom").map(({ value, label }) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </MetricsBarFilter>
      {metrics.map(({ label, value, change, course }) => (
        <Metric key={label} asChild>
          <Link to="/reports">
            <MetricLabel>{label}</MetricLabel>
            <MetricValue>{value ?? "–"}</MetricValue>
            <span className="flex items-center gap-2">
              {course.length > 1 ? <Sparkline data={course} className="rtl:-scale-x-100" /> : null}
              {change === null ? null : <MetricTrend value={Math.round(change)} />}
            </span>
          </Link>
        </Metric>
      ))}
      <p className="flex shrink-0 items-center gap-2 px-4 text-sm">
        <span aria-hidden className="size-2 rounded-full bg-positive" />
        {m.visitors_now({ count: live.data?.visitors ?? 0 })}
      </p>
    </MetricsBar>
  )
}
