import { createFileRoute } from "@tanstack/react-router"
import { SettingsPage } from "../../../../components/SettingsPage"
import { AppsPage } from "../../../../features/apps/AppsPage"
import { ServiceKeysList } from "../../../../features/serviceKeys/ServiceKeysList"
import { StoreAppsList } from "../../../../features/storeApps/StoreAppsList"
import { m } from "../../../../paraglide/messages.js"

export const Route = createFileRoute("/_app/settings/apps/")({
  component: () => (
    <SettingsPage title={m.apps()}>
      <StoreAppsList />
      <ServiceKeysList />
      <AppsPage />
    </SettingsPage>
  ),
})
