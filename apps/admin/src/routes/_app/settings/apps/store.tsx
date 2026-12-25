import { createFileRoute } from "@tanstack/react-router"
import { AppStorePage } from "../../../../features/storeApps/AppStorePage"

export const Route = createFileRoute("/_app/settings/apps/store")({
  component: AppStorePage,
})
