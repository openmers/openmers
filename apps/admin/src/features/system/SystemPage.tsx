import { Alert, Container, Heading, Skeleton, Text } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import type { ReactNode } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { formatDate } from "../../lib/format"
import { m } from "../../paraglide/messages.js"
import { PageContainer } from "../shell/PageContainer"

function Card({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Container className="flex flex-col gap-1">
      <Text size="small" className="text-muted-foreground">
        {label}
      </Text>
      <Text size="large" weight="plus">
        {children}
      </Text>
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
    <PageContainer>
      <div className="flex flex-col gap-1">
        <Heading level="h1">{m.system()}</Heading>
        <Text className="text-muted-foreground">
          {m.read_only_status_of_this_openmers_instance()}
        </Text>
      </div>
      {query.error ? (
        <Alert variant="error">{toApiError(query.error).message}</Alert>
      ) : !data ? (
        <Skeleton className="h-40" />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Card label={m.version()}>{data.version}</Card>
            <Card label={m.migrations_applied()}>{data.migrations.applied}</Card>
            <Card label={m.latest_migration()}>{data.migrations.latest ?? m.none_2()}</Card>
            <Card label={m.migration_status()}>{migrationCheckLabel(data.migrations.check)}</Card>
            <Card label={m.backups()}>{BACKUP_LABEL[data.backup]}</Card>
            <Card label={m.server_time()}>{formatDate(data.time)}</Card>
          </div>
          <Container className="flex flex-col gap-3">
            <Heading level="h2">{m.outbox()}</Heading>
            <div className="grid gap-4 sm:grid-cols-3">
              <Card label={m.pending()}>{data.outbox.pending}</Card>
              <Card label={m.failed_2()}>{data.outbox.failed}</Card>
              <Card label={m.dead()}>{data.outbox.dead}</Card>
            </div>
            <Text size="small">
              <Link to="/settings/outbox" className="text-sm font-medium hover:underline">
                {m.inspect_failed_and_dead_jobs_in_the_outbox()}
              </Link>
            </Text>
          </Container>
        </>
      )}
    </PageContainer>
  )
}
