import { Alert, buttonVariants, formatDate, Skeleton } from "@openmers/ui"
import { CalendarClock } from "@openmers/ui/icons"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { LinkRow, LinkRows } from "../../components/LinkRows"
import { EmptyCard, SettingsPage } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { LaunchStatus } from "./LaunchStatus"
import type { Launch } from "./launchForm"

function facts(launch: Launch): string {
  const day = (time: number | null) => (time === null ? "…" : formatDate(time))
  const { startsAt, endsAt } = launch
  return [
    startsAt === null && endsAt === null ? null : `${day(startsAt)} – ${day(endsAt)}`,
    m.launch_counts({
      promotions: launch.promotions.length,
      lists: launch.priceLists.length,
      colors: Object.keys(launch.theme).length,
    }),
  ]
    .filter(Boolean)
    .join(" · ")
}

/** Promotions → Launches: what goes live together, and when. */
export function LaunchesPage() {
  const canWrite = usePermissions().can("promotions:write")
  const query = useQuery(rpc.admin.launches.list.queryOptions({ input: {} }))
  return (
    <SettingsPage
      title={m.launches()}
      hint={m.launches_hint()}
      action={
        canWrite ? (
          <Link
            to="/launches/new"
            className={buttonVariants({ size: "small", variant: "secondary" })}
          >
            {m.new_launch()}
          </Link>
        ) : null
      }
    >
      {query.error ? (
        <Alert variant="error">{toApiError(query.error).message}</Alert>
      ) : !query.data ? (
        <Skeleton className="h-24" />
      ) : query.data.items.length === 0 ? (
        <EmptyCard>{m.no_launches_yet()}</EmptyCard>
      ) : (
        <LinkRows label={m.launches()}>
          {query.data.items.map((launch) => (
            <LinkRow
              key={launch.publicId}
              link={{ to: "/launches/$launchId", params: { launchId: launch.publicId } }}
              icon={CalendarClock}
              title={launch.name}
              hint={facts(launch)}
              end={<LaunchStatus status={launch.status} />}
            />
          ))}
        </LinkRows>
      )}
    </SettingsPage>
  )
}
