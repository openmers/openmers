import { createFileRoute } from "@tanstack/react-router"
import { DocumentTemplatePage } from "../../../../../features/documentTemplates/DocumentTemplatePage"

export const Route = createFileRoute("/_app/settings/shipping/documents/$documentId")({
  component: function DocumentTemplateRoute() {
    const { documentId } = Route.useParams()
    return <DocumentTemplatePage key={documentId} id={documentId} />
  },
})
