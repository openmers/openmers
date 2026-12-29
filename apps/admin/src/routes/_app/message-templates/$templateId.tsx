import { createFileRoute } from "@tanstack/react-router"
import { TemplatePage } from "../../../features/messages/TemplateEditor"

export const Route = createFileRoute("/_app/message-templates/$templateId")({
  component: function TemplateRoute() {
    const { templateId } = Route.useParams()
    return <TemplatePage key={templateId} id={templateId} />
  },
})
