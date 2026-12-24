import { createFileRoute } from "@tanstack/react-router"
import { LaunchPage } from "../../../features/launches/LaunchPage"

export const Route = createFileRoute("/_app/launches/$launchId")({
  component: function LaunchRoute() {
    const { launchId } = Route.useParams()
    return <LaunchPage key={launchId} launchId={launchId} />
  },
})
