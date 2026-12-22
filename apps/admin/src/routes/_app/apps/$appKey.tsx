import { createFileRoute } from "@tanstack/react-router"
import { AppPageView } from "../../../features/storeApps/AppPageView"

export const Route = createFileRoute("/_app/apps/$appKey")({
  component: function AppRoute() {
    const { appKey } = Route.useParams()
    return (
      <div className="flex h-200 flex-col">
        <AppPageView key={appKey} appKey={appKey} />
      </div>
    )
  },
})
