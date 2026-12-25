import { Alert, buttonVariants, Skeleton, Text } from "@openmers/ui"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { SettingsPage } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { usePermissions } from "../../lib/permissions"
import { m } from "../../paraglide/messages.js"
import { serverErrorMessage } from "../apps/appsForm"
import { NotFound } from "../shell/NotFound"
import { usePageTitle } from "../shell/usePageTitle"
import { SourceLink } from "./AppSource"
import { DraftChanges } from "./DraftChanges"
import { DraftCheckout } from "./DraftCheckout"
import { DraftRights } from "./DraftRights"
import { DraftStorefront } from "./DraftStorefront"
import { StoreAppIcon } from "./StoreAppIcon"

/** What a live app may do and where it shows, as it was read before it went live. */
export function AppDetailPage({ appKey }: { appKey: string }) {
  const { canGlobal } = usePermissions()
  const apps = useQuery(rpc.admin.storeApps.list.queryOptions())
  const app = apps.data?.items.find(({ key, currentVersion }) => key === appKey && currentVersion)
  const id = app?.liveDraft
  const query = useQuery({
    ...rpc.admin.storeApps.drafts.review.queryOptions({ input: { id: id ?? "" } }),
    enabled: Boolean(id),
  })
  usePageTitle(app?.name ?? null)
  const error = apps.error ?? query.error
  if (error) return <Alert variant="error">{serverErrorMessage(error)}</Alert>
  if (apps.data && !app) return <NotFound />
  if (!app || (id && !query.data)) return <Skeleton className="h-96 w-full" />
  const link = buttonVariants({ size: "small", variant: "secondary" })
  return (
    <SettingsPage
      icon={<StoreAppIcon icon={app.icon} className="size-12" />}
      title={app.name}
      hint={app.description}
    >
      <div className="flex flex-wrap items-center gap-3">
        <Text size="small">{m.version_2({ currentVersion: app.currentVersion ?? 0 })}</Text>
        {app.source ? <SourceLink source={app.source} /> : null}
        <div className="ms-auto flex gap-2">
          <Link to="/settings/apps/$appKey/versions" params={{ appKey }} className={link}>
            {m.versions()}
          </Link>
          {app.enabled && app.hasPage ? (
            <Link to="/apps/$appKey" params={{ appKey }} className={link}>
              {m.open()}
            </Link>
          ) : null}
        </div>
      </div>
      {app.enabled ? null : <Alert variant="warning">{m.paused_app_hint()}</Alert>}
      {query.data ? (
        <>
          <DraftRights review={query.data} live />
          <DraftStorefront
            review={query.data}
            works={app.enabled && canGlobal("apps:write")}
            live
          />
          <DraftCheckout
            checkout={query.data.checkout}
            passOnFailure={query.data.checkout?.passOnFailure ?? false}
          />
          <DraftChanges changes={query.data.changes} />
        </>
      ) : null}
    </SettingsPage>
  )
}
