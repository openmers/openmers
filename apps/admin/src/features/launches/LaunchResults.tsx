import { Alert, Heading, SkeletonCard, Text } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { meQuery } from "../../lib/session"
import { m } from "../../paraglide/messages.js"
import { dayInTimeZone, shiftDay } from "../dashboard/reportMath"
import { SalesChart } from "../dashboard/SalesChart"
import { StatCards } from "../dashboard/StatCards"

/** Reports cover a year at most. */
const MOST_DAYS = 365

/** What the shop sold on the days of a launch that is live or over. */
export function LaunchResults({ startsAt, endsAt }: { startsAt: number; endsAt: number | null }) {
  const { data: me } = useQuery(meQuery())
  const canRead = usePermissions().can("reports:read")
  const day = (time: number) => dayInTimeZone(time, me?.timezone ?? "UTC")
  const to = day(Math.min(endsAt ?? Number.POSITIVE_INFINITY, Date.now()))
  const earliest = shiftDay(to, 1 - MOST_DAYS)
  const from = day(startsAt) > earliest ? day(startsAt) : earliest
  const query = useQuery({
    ...rpc.admin.reports.overview.queryOptions({ input: { from, to } }),
    enabled: canRead && me !== undefined,
  })
  if (!canRead) return null
  return (
    <section className="flex flex-col gap-4 border-t border-border pt-4">
      <div className="flex flex-col gap-1">
        <Heading level="h2">{m.launch_results()}</Heading>
        <Text size="small" className="text-muted-foreground">
          {m.launch_results_hint()}
        </Text>
      </div>
      {query.error ? (
        <Alert variant="error">{toApiError(query.error).message}</Alert>
      ) : !query.data ? (
        <SkeletonCard className="h-40" />
      ) : query.data.currencies.length === 0 ? (
        <Text size="small" className="text-muted-foreground">
          {m.no_sales_in_this_period()}
        </Text>
      ) : (
        query.data.currencies.map(({ currency, current, previous, days }) => (
          <div key={currency} className="flex flex-col gap-4">
            <StatCards currency={currency} current={current} previous={previous} />
            <SalesChart currency={currency} days={days} />
          </div>
        ))
      )}
    </section>
  )
}
