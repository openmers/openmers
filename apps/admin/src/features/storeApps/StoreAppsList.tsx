import {
  Alert,
  Badge,
  Button,
  buttonVariants,
  Container,
  StatusBadge,
  Text,
  toast,
} from "@openmers/ui"
import { Blocks } from "@openmers/ui/icons"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { EmptyCard, SettingsSection } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { formatDate } from "../../lib/format"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { permissionsLabel, serverErrorMessage } from "../apps/appsForm"
import { AppHealth } from "./AppHealth"
import { CheckForUpdate, SourceLink } from "./AppSource"
import { AppStoreLink } from "./AppStorePage"
import { StoreAppIcon } from "./StoreAppIcon"
import { UploadApp } from "./UploadApp"

type StoreApp = Awaited<ReturnType<typeof rpc.admin.storeApps.list>>["items"][number]

/** Small apps written for this shop, with their open drafts; those who may add one always see it. */
export function StoreAppsList() {
  const { canGlobal } = usePermissions()
  const canWrite = canGlobal("apps:write")
  const query = useQuery(rpc.admin.storeApps.list.queryOptions())
  if (query.error) return <Alert variant="error">{serverErrorMessage(query.error)}</Alert>
  if (!query.data || (query.data.items.length === 0 && !canWrite)) return null
  return (
    <SettingsSection
      title={m.this_shops_own_apps()}
      hint={m.written_for_this_shop_with_the_agent_a()}
    >
      {query.data.available ? null : (
        <Alert variant="warning">{m.this_server_is_not_set_up_to_run()}</Alert>
      )}
      {query.data.items.length === 0 ? (
        <EmptyCard
          icon={Blocks}
          title={m.no_own_apps_yet()}
          description={m.describe_an_app_to_the_assistant_or_upload()}
        >
          <AddApp />
        </EmptyCard>
      ) : (
        <>
          <Container className="py-1">
            <ul className="flex flex-col divide-y">
              {query.data.items.map((app) => (
                <AppRow key={app.key} app={app} />
              ))}
            </ul>
          </Container>
          {canWrite ? (
            <div className="flex justify-end">
              <AddApp />
            </div>
          ) : null}
        </>
      )}
    </SettingsSection>
  )
}

function AddApp() {
  return (
    <div className="flex flex-wrap justify-center gap-2">
      <UploadApp />
      <AppStoreLink />
    </div>
  )
}

function AppRow({ app }: { app: StoreApp }) {
  const live = app.currentVersion !== null
  return (
    <li className="flex flex-wrap items-center gap-3 py-3">
      <StoreAppIcon icon={app.icon} />
      <div className="flex min-w-56 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          {live ? (
            <Link
              to="/settings/apps/$appKey"
              params={{ appKey: app.key }}
              className="text-sm font-medium hover:underline"
            >
              {app.name}
            </Link>
          ) : (
            <Text weight="plus">{app.name}</Text>
          )}
          <AppStatus app={app} />
          {live ? <Badge>{m.version_2({ currentVersion: app.currentVersion ?? 0 })}</Badge> : null}
          {live && app.drafts.some((draft) => draft.source) ? (
            <Badge color="blue">{m.update_available()}</Badge>
          ) : null}
        </div>
        {app.description ? <Text size="small">{app.description}</Text> : null}
        {live ? (
          <Text size="small" className="text-muted-foreground">
            {m.may_use({ permissions: permissionsLabel(app.permissions) })}
          </Text>
        ) : null}
        {app.source ? <SourceLink source={app.source} /> : null}
        {live && !app.enabled ? <Text size="small">{m.paused_app_hint()}</Text> : null}
        <AppHealth app={app} />
        {app.drafts.map((draft) => (
          <Link
            key={draft.id}
            to="/settings/apps/drafts/$draftId"
            params={{ draftId: draft.id }}
            className="text-sm text-link hover:underline"
          >
            {live && draft.source
              ? m.review_update_from({ updatedAt: formatDate(draft.updatedAt) })
              : m.review_draft_from({ updatedAt: formatDate(draft.updatedAt) })}
          </Link>
        ))}
      </div>
      {live && app.enabled && app.hasPage ? (
        <Link
          to="/apps/$appKey"
          params={{ appKey: app.key }}
          className={buttonVariants({ size: "small", variant: "secondary" })}
        >
          {m.open()}
        </Link>
      ) : null}
      {app.source ? <CheckForUpdate appKey={app.key} /> : null}
      {live ? <PauseApp app={app} /> : null}
      {live ? (
        <Link
          to="/settings/apps/$appKey"
          params={{ appKey: app.key }}
          className={buttonVariants({ size: "small", variant: "transparent" })}
        >
          {m.details()}
        </Link>
      ) : null}
    </li>
  )
}

function AppStatus({ app }: { app: StoreApp }) {
  if (app.currentVersion === null) return <StatusBadge color="grey">{m.draft()}</StatusBadge>
  if (!app.enabled) return <StatusBadge color="orange">{m.paused()}</StatusBadge>
  if (app.health.state === "failing") return <StatusBadge color="red">{m.failing()}</StatusBadge>
  if (app.health.state === "stopped") return <StatusBadge color="red">{m.stopped()}</StatusBadge>
  return <StatusBadge color="green">{m.live()}</StatusBadge>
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
      {app.enabled ? m.pause() : m.resume()}
    </Button>
  )
}
