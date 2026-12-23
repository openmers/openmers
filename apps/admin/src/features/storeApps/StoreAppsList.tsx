import {
  Alert,
  Badge,
  Button,
  buttonVariants,
  Container,
  Heading,
  StatusBadge,
  Text,
  toast,
} from "@openmers/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { rpc } from "../../lib/api"
import { formatDate } from "../../lib/format"
import { usePermissions } from "../../lib/permissions"
import { permissionsLabel, serverErrorMessage } from "../apps/appsForm"
import { AppHealth } from "./AppHealth"
import { VersionHistory } from "./VersionHistory"

type StoreApp = Awaited<ReturnType<typeof rpc.admin.storeApps.list>>["items"][number]

/** Small apps written for this shop, with their open drafts; absent while there are none. */
export function StoreAppsList() {
  const query = useQuery(rpc.admin.storeApps.list.queryOptions())
  if (query.error) return <Alert variant="error">{serverErrorMessage(query.error)}</Alert>
  if (!query.data || query.data.items.length === 0) return null
  return (
    <Container className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <Heading level="h2">This shop's own apps</Heading>
        <Text size="small" className="text-muted-foreground">
          Written for this shop with the agent. A draft changes nothing until you review and apply
          it.
        </Text>
      </div>
      {query.data.available ? null : (
        <Alert variant="warning">
          This server is not set up to run apps, so their pages and jobs do not work here.
        </Alert>
      )}
      <ul className="flex flex-col divide-y">
        {query.data.items.map((app) => (
          <AppRow key={app.key} app={app} />
        ))}
      </ul>
    </Container>
  )
}

function AppRow({ app }: { app: StoreApp }) {
  const live = app.currentVersion !== null
  return (
    <li className="flex flex-wrap items-center gap-3 py-3">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <Text weight="plus">{app.name}</Text>
          <AppStatus app={app} />
          {live ? <Badge size="2xsmall">Version {app.currentVersion}</Badge> : null}
        </div>
        {app.description ? <Text size="small">{app.description}</Text> : null}
        {live ? (
          <Text size="small" className="text-muted-foreground">
            May use: {permissionsLabel(app.permissions)}
          </Text>
        ) : null}
        <AppHealth app={app} />
        {app.drafts.map((draft) => (
          <Link
            key={draft.id}
            to="/settings/apps/drafts/$draftId"
            params={{ draftId: draft.id }}
            className="txt-compact-small text-fg-interactive hover:underline"
          >
            Review draft from {formatDate(draft.updatedAt)}
          </Link>
        ))}
      </div>
      {live && app.enabled && app.hasPage ? (
        <Link
          to="/apps/$appKey"
          params={{ appKey: app.key }}
          className={buttonVariants({ size: "small", variant: "secondary" })}
        >
          Open
        </Link>
      ) : null}
      {live ? <PauseApp app={app} /> : null}
      {live ? <VersionHistory app={app} /> : null}
    </li>
  )
}

function AppStatus({ app }: { app: StoreApp }) {
  if (app.currentVersion === null) return <StatusBadge color="grey">Draft</StatusBadge>
  if (!app.enabled) return <StatusBadge color="orange">Paused</StatusBadge>
  if (app.health.state === "failing") return <StatusBadge color="red">Failing</StatusBadge>
  if (app.health.state === "stopped") return <StatusBadge color="red">Stopped</StatusBadge>
  return <StatusBadge color="green">Live</StatusBadge>
}

function PauseApp({ app }: { app: StoreApp }) {
  const { canGlobal } = usePermissions()
  const queryClient = useQueryClient()
  const change = useMutation({
    mutationFn: () => rpc.admin.storeApps.setEnabled({ key: app.key, enabled: !app.enabled }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: rpc.admin.storeApps.key() }),
    onError: (error) => toast.error(serverErrorMessage(error)),
  })
  if (!canGlobal("apps:write")) return null
  return (
    <Button
      type="button"
      size="small"
      variant="secondary"
      isLoading={change.isPending}
      onClick={() => change.mutate()}
    >
      {app.enabled ? "Pause" : "Resume"}
    </Button>
  )
}
