import { createFileRoute } from "@tanstack/react-router"
import { NewAutomationPage } from "../../../features/automations/NewAutomationPage"

export const Route = createFileRoute("/_app/automations/new")({
  validateSearch: (search: Record<string, unknown>): { template?: string } =>
    typeof search.template === "string" && search.template ? { template: search.template } : {},
  component: function NewAutomationRoute() {
    return <NewAutomationPage template={Route.useSearch().template} />
  },
})
