import { createFileRoute } from "@tanstack/react-router"
import { AutomationPage } from "../../../features/automations/AutomationPage"

export const Route = createFileRoute("/_app/automations/$automationId/")({
  component: function AutomationRoute() {
    const { automationId } = Route.useParams()
    return <AutomationPage key={automationId} id={automationId} />
  },
})
