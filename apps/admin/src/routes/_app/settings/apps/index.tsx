import { createFileRoute } from "@tanstack/react-router"
import { AppsPage } from "../../../../features/apps/AppsPage"
import { ServiceKeysList } from "../../../../features/serviceKeys/ServiceKeysList"
import { StoreAppsList } from "../../../../features/storeApps/StoreAppsList"

export const Route = createFileRoute("/_app/settings/apps/")({
  component: () => (
    <div className="flex flex-col gap-4">
      <StoreAppsList />
      <ServiceKeysList />
      <AppsPage />
    </div>
  ),
})
