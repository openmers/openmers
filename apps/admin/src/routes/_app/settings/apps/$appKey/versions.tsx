import { createFileRoute } from "@tanstack/react-router"
import { AppVersionsPage } from "../../../../../features/storeApps/AppVersionsPage"

export const Route = createFileRoute("/_app/settings/apps/$appKey/versions")({
  component: function Versions() {
    return <AppVersionsPage {...Route.useParams()} />
  },
})
