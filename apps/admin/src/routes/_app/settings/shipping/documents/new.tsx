import { createFileRoute } from "@tanstack/react-router"
import { NewDocumentTemplatePage } from "../../../../../features/documentTemplates/NewDocumentTemplatePage"

export const Route = createFileRoute("/_app/settings/shipping/documents/new")({
  validateSearch: (search: Record<string, unknown>): { from?: string } =>
    typeof search.from === "string" ? { from: search.from } : {},
  component: function NewDocumentTemplateRoute() {
    const { from } = Route.useSearch()
    return <NewDocumentTemplatePage from={from} />
  },
})
