import { Alert, buttonVariants, Container, formatDate, SkeletonCard } from "@openmers/ui"
import { CalendarClock, Plus, Undo2 } from "@openmers/ui/icons"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { LinkRow, LinkRows } from "../../components/LinkRows"
import { EmptyCard, SettingsPage } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { LaunchStatus } from "./LaunchStatus"
import { LaunchTimeline, planned } from "./LaunchTimeline"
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
  const launches = query.data?.items ?? []
  const calendar = launches.filter(({ status }) => planned(status))
  return (
    <SettingsPage
      title={m.launches()}
      hint={m.launches_hint()}
      action={
        canWrite && launches.length > 0 ? (
          <Link
            to="/launches/new"
            className={buttonVariants({ size: "small", variant: "secondary" })}
          >
            <Plus aria-hidden />
            {m.new_launch()}
          </Link>
        ) : null
      }
    >
      {calendar.length > 0 ? (
        <Container>
          <LaunchTimeline launches={calendar.map((item) => ({ ...item, id: item.publicId }))} />
        </Container>
      ) : null}
      {query.error ? (
        <Alert variant="error">{toApiError(query.error).message}</Alert>
      ) : !query.data ? (
        <SkeletonCard className="h-24" />
      ) : launches.length === 0 ? (
        <>
          <EmptyCard
            icon={CalendarClock}
            title={m.no_launches_yet()}
            description={m.no_launches_hint()}
          />
          {canWrite ? (
            <LinkRows label={m.new_launch()}>
              <LinkRow
                link={{ to: "/launches/new" }}
                icon={Undo2}
                title={m.launch_start_temporary()}
              />
              <LinkRow
                link={{ to: "/launches/new", search: { stays: 1 } }}
                icon={CalendarClock}
                title={m.launch_start_stays()}
              />
            </LinkRows>
          ) : null}
        </>
      ) : (
        <LinkRows label={m.launches()}>
          {launches.map((launch) => (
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
