import { createFileRoute } from "@tanstack/react-router"
import { TemplatePage } from "../../../../../features/notifications/TemplatePage"

export const Route = createFileRoute("/_app/settings/notifications/$audience/$type")({
  component: function Mail() {
    return <TemplatePage {...Route.useParams()} />
  },
})
