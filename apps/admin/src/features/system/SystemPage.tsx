import { Alert, Container, SkeletonCard } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import type { ReactNode } from "react"
import { LinkRow, LinkRows } from "../../components/LinkRows"
import { SettingsPage, SettingsSection } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { formatDate } from "../../lib/format"
import { m } from "../../paraglide/messages.js"

/** One fact of the installation: its name, then its value. */
function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-border py-3 last:border-b-0">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-end break-words">{children}</dd>
    </div>
  )
}

function Facts({ children }: { children: ReactNode }) {
  return (
    <Container className="py-1">
      <dl className="flex flex-col">{children}</dl>
    </Container>
  )
}

/** Human label of the build-migration readiness check. */
function migrationCheckLabel(check: {
  status: "ok" | "pending" | "unknown"
  pending: number
}): string {
  if (check.status === "pending") return m.pending_2({ pending: check.pending })
  if (check.status === "unknown") return m.unknown()
  return m.up_to_date()
}

/** The app only sees its settings: a copy made by hand or by the host does not show here. */
const BACKUP_LABEL = {
  configured: m.continuous_copy_is_set_up(),
  missing: m.no_automatic_copy_set_up(),
  disabled: m.turned_off(),
}

/** Settings → System: version, migration bookkeeping and outbox queue counts (read-only). */
export function SystemPage() {
  const query = useQuery(rpc.admin.system.status.queryOptions())
  const { data } = query

  return (
    <SettingsPage title={m.system()} hint={m.read_only_status_of_this_openmers_instance()}>
      {query.error ? (
        <Alert variant="error">{toApiError(query.error).message}</Alert>
      ) : !data ? (
        <SkeletonCard className="h-40" />
      ) : (
        <>
          <Facts>
            <Fact label={m.version()}>{data.version}</Fact>
            <Fact label={m.migrations_applied()}>{data.migrations.applied}</Fact>
            <Fact label={m.latest_migration()}>{data.migrations.latest ?? m.none_2()}</Fact>
            <Fact label={m.migration_status()}>{migrationCheckLabel(data.migrations.check)}</Fact>
            <Fact label={m.backups()}>{BACKUP_LABEL[data.backup]}</Fact>
            <Fact label={m.server_time()}>{formatDate(data.time)}</Fact>
          </Facts>
          <SettingsSection title={m.outbox()}>
            <Facts>
              <Fact label={m.pending()}>{data.outbox.pending}</Fact>
              <Fact label={m.failed_2()}>{data.outbox.failed}</Fact>
              <Fact label={m.dead()}>{data.outbox.dead}</Fact>
            </Facts>
            <LinkRows>
              <LinkRow
                link={{ to: "/settings/outbox" }}
                title={m.inspect_failed_and_dead_jobs_in_the_outbox()}
              />
            </LinkRows>
          </SettingsSection>
        </>
      )}
    </SettingsPage>
  )
}
