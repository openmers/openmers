import { createFileRoute } from "@tanstack/react-router"
import { NewTemplatePage } from "../../../features/messages/TemplateEditor"

export const Route = createFileRoute("/_app/message-templates/new")({
  validateSearch: (search: Record<string, unknown>): { from?: string } =>
    typeof search.from === "string" && search.from ? { from: search.from } : {},
  component: function NewTemplateRoute() {
    return <NewTemplatePage from={Route.useSearch().from} />
  },
})
