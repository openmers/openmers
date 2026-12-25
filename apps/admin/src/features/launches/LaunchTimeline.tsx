import { cn, formatDate, Text } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { rpc } from "../../lib/api"
import { dateMs } from "../../lib/dateInput"
import { m } from "../../paraglide/messages.js"
import type { LaunchValues } from "./launchForm"

const DAYS = 21
const DAY_MS = 86_400_000

type Span = { id: string; name: string; startsAt: number | null; endsAt: number | null }

const midnight = (time: number) => new Date(time).setHours(0, 0, 0, 0)

/** Three weeks around `focus`: which launches run on which days. */
export function LaunchTimeline({
  launches,
  current,
}: {
  launches: Span[]
  /** The one being edited, drawn in the main color. */
  current?: Span
}) {
  const now = Date.now()
  const first = midnight(midnight(current?.startsAt ?? now) - 3 * DAY_MS)
  // Rounded: a day on which the clocks change is not 24 hours long.
  const dayOf = (time: number) => Math.round((midnight(time) - first) / DAY_MS)
  const days = Array.from({ length: DAYS }, (_, day) => midnight(first + day * DAY_MS + DAY_MS / 2))
  const bars = [...launches, ...(current ? [current] : [])]
    .map((launch) => ({
      launch,
      from: Math.max(0, dayOf(launch.startsAt ?? now)),
      to: Math.min(DAYS - 1, launch.endsAt === null ? DAYS : dayOf(launch.endsAt)),
    }))
    .filter(({ from, to }) => from < DAYS && to >= from)
    .map(({ launch, from, to }) => ({
      launch,
      place: { gridColumn: `${from + 1} / ${to + 2}` },
    }))
  return (
    <div className="flex flex-col gap-2 overflow-x-auto">
      <div aria-hidden className="grid min-w-xl grid-cols-21 text-center text-xs">
        {days.map((day, index) => (
          <span key={day} className="flex flex-col items-center text-muted-foreground">
            <span className="h-4 whitespace-nowrap">
              {index === 0 || new Date(day).getDate() === 1
                ? formatDate(day, undefined, { month: "short" })
                : null}
            </span>
            <span
              className={cn(
                "flex size-6 items-center justify-center rounded-md tabular-nums",
                day === midnight(now) && "bg-foreground font-medium text-background",
              )}
            >
              {new Date(day).getDate()}
            </span>
          </span>
        ))}
      </div>
      <ul aria-label={m.launch_calendar()} className="flex min-w-xl flex-col gap-1">
        {bars.map(({ launch, place }) => (
          <li key={launch.id} className="grid grid-cols-21">
            <span
              style={place}
              title={`${launch.name} · ${formatDate(launch.startsAt ?? now)} – ${launch.endsAt === null ? "…" : formatDate(launch.endsAt)}`}
              className={cn(
                "truncate rounded-md px-2 py-0.5 text-xs",
                launch === current ? "bg-primary text-primary-foreground" : "bg-muted",
              )}
            >
              {launch.name}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** The launch being edited among the others on the calendar. */
export function LaunchCalendar({ id = "new", value }: { id?: string; value: LaunchValues }) {
  const { data } = useQuery(rpc.admin.launches.list.queryOptions({ input: {} }))
  const others = (data?.items ?? [])
    .filter(({ publicId, status }) => publicId !== id && planned(status))
    .map((launch) => ({ ...launch, id: launch.publicId }))
  const current = {
    id,
    name: value.name.trim() || m.new_launch(),
    startsAt: dateMs(value.startsAt),
    endsAt: value.temporary ? dateMs(value.endsAt) : null,
  }
  return (
    <div className="flex flex-col gap-2">
      <LaunchTimeline launches={others} current={current} />
      {data && others.length === 0 ? (
        <Text size="small" className="text-muted-foreground">
          {m.no_other_launches()}
        </Text>
      ) : null}
    </div>
  )
}

export const planned = (status: string) => status === "scheduled" || status === "active"
