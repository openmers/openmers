import { Alert, buttonVariants, Skeleton, Text } from "@openmers/ui"
import { Link } from "@tanstack/react-router"
import { SettingsPage } from "../../components/SettingsPage"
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
import { useLiveApp } from "./useLiveApp"

/** What a live app may do and where it shows, as it was read before it went live. */
export function AppDetailPage({ appKey }: { appKey: string }) {
  const { canGlobal } = usePermissions()
  const { app, missing, review, reviewLoading, error } = useLiveApp(appKey)
  usePageTitle(app?.name ?? null)
  if (error) return <Alert variant="error">{serverErrorMessage(error)}</Alert>
  if (missing) return <NotFound />
  if (!app || reviewLoading) return <Skeleton className="h-96 w-full" />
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
          {review?.services.some(({ key }) => key) && canGlobal("apps:write") ? (
            <Link to="/settings/apps/$appKey/keys" params={{ appKey }} className={link}>
              {m.app_keys()}
            </Link>
          ) : null}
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
      {review ? (
        <>
          <DraftRights review={review} live />
          <DraftStorefront review={review} works={app.enabled && canGlobal("apps:write")} live />
          <DraftCheckout
            checkout={review.checkout}
            passOnFailure={review.checkout?.passOnFailure ?? false}
          />
          <DraftChanges changes={review.changes} />
        </>
      ) : null}
    </SettingsPage>
  )
}
