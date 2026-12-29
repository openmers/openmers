import { createFileRoute } from "@tanstack/react-router"
import { MessagePage } from "../../../features/automations/MessagePage"

export const Route = createFileRoute("/_app/automations/$automationId/$messageId")({
  component: function AutomationMessageRoute() {
    const params = Route.useParams()
    return <MessagePage key={params.messageId} {...params} />
  },
})
