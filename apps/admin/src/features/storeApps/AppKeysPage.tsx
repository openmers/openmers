import { Alert, buttonVariants, Container, Skeleton, StatusBadge, toast } from "@openmers/ui"
import { useQueryClient } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { SettingsPage } from "../../components/SettingsPage"
import { rpc } from "../../lib/api"
import { m } from "../../paraglide/messages.js"
import { serverErrorMessage } from "../apps/appsForm"
import { ServiceKeyForm } from "../serviceKeys/ServiceKeyForm"
import { NotFound } from "../shell/NotFound"
import { usePageTitle } from "../shell/usePageTitle"
import { keysOf } from "./keysOf"
import { StoreAppIcon } from "./StoreAppIcon"
import { useLiveApp } from "./useLiveApp"

/** The keys of the services an app talks to. They are typed in here, as the app itself never sees them. */
export function AppKeysPage({ appKey }: { appKey: string }) {
  const queryClient = useQueryClient()
  const { app, missing, review, error } = useLiveApp(appKey)
  usePageTitle(app?.name ?? null)
  if (error) return <Alert variant="error">{serverErrorMessage(error)}</Alert>
  if (missing) return <NotFound />
  if (!app || !review) return <Skeleton className="h-96 w-full" />
  return (
    <SettingsPage
      icon={<StoreAppIcon icon={app.icon} className="size-12" />}
      title={app.name}
      hint={m.app_keys_hint()}
      action={
        app.enabled && app.hasPage ? (
          <Link
            to="/apps/$appKey"
            params={{ appKey }}
            className={buttonVariants({ size: "small", variant: "secondary" })}
          >
            {m.app_keys_back()}
          </Link>
        ) : null
      }
    >
      <Container className="flex flex-col divide-y py-2">
        {keysOf(review.services).map(({ name, label, hosts, ready }) => (
          <div key={name} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start">
            <div className="min-w-0 flex-1">
              <ServiceKeyForm
                name={name}
                label={label}
                hosts={hosts}
                saveLabel={ready ? m.replace() : undefined}
                onSaved={() => {
                  toast.success(m.app_key_saved())
                  void queryClient.invalidateQueries({ queryKey: rpc.admin.storeApps.key() })
                }}
              />
            </div>
            <StatusBadge color={ready ? "green" : "grey"}>
              {ready ? m.app_key_saved() : m.app_key_missing()}
            </StatusBadge>
          </div>
        ))}
      </Container>
    </SettingsPage>
  )
}
