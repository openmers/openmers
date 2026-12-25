import { createFileRoute } from "@tanstack/react-router"
import { AppDetailPage } from "../../../../../features/storeApps/AppDetailPage"

export const Route = createFileRoute("/_app/settings/apps/$appKey/")({
  component: function Detail() {
    return <AppDetailPage {...Route.useParams()} />
  },
})
