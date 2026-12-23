import { Alert, Container, Heading, Skeleton, Text } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import type { ReactNode } from "react"
import { rpc } from "../../lib/api"
import { toApiError } from "../../lib/apiError"
import { formatDate } from "../../lib/format"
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
  if (check.status === "pending") return `Pending (${check.pending})`
  if (check.status === "unknown") return "Unknown"
  return "Up to date"
}

/** The app only sees its settings: a copy made by hand or by the host does not show here. */
const BACKUP_LABEL = {
  configured: "Continuous copy is set up",
  missing: "No automatic copy set up",
  disabled: "Turned off",
}

/** Settings → System: version, migration bookkeeping and outbox queue counts (read-only). */
export function SystemPage() {
  const query = useQuery(rpc.admin.system.status.queryOptions())
  const { data } = query

  return (
    <PageContainer>
      <div className="flex flex-col gap-1">
        <Heading level="h1">System</Heading>
        <Text className="text-muted-foreground">Read-only status of this Openmers instance.</Text>
      </div>
      {query.error ? (
        <Alert variant="error">{toApiError(query.error).message}</Alert>
      ) : !data ? (
        <Skeleton className="h-40" />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Card label="Version">{data.version}</Card>
            <Card label="Migrations applied">{data.migrations.applied}</Card>
            <Card label="Latest migration">{data.migrations.latest ?? "none"}</Card>
            <Card label="Migration status">{migrationCheckLabel(data.migrations.check)}</Card>
            <Card label="Backups">{BACKUP_LABEL[data.backup]}</Card>
            <Card label="Server time">{formatDate(data.time)}</Card>
          </div>
          <Container className="flex flex-col gap-3">
            <Heading level="h2">Outbox</Heading>
            <div className="grid gap-4 sm:grid-cols-3">
              <Card label="Pending">{data.outbox.pending}</Card>
              <Card label="Failed">{data.outbox.failed}</Card>
              <Card label="Dead">{data.outbox.dead}</Card>
            </div>
            <Text size="small">
              <Link to="/settings/outbox" className="txt-compact-small-plus hover:underline">
                Inspect failed and dead jobs in the outbox
              </Link>
            </Text>
          </Container>
        </>
      )}
    </PageContainer>
  )
}
