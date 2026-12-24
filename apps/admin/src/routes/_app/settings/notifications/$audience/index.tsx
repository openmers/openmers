import { createFileRoute } from "@tanstack/react-router"
import { AudiencePage } from "../../../../../features/notifications/AudiencePage"

export const Route = createFileRoute("/_app/settings/notifications/$audience/")({
  component: function Mails() {
    return <AudiencePage {...Route.useParams()} />
  },
})
