import { createFileRoute } from "@tanstack/react-router"
import { ContentTypePage } from "../../../../features/content/ContentTypePage"

export const Route = createFileRoute("/_app/content/$typeId/$field")({
  component: function Opened() {
    const { typeId, field } = Route.useParams()
    return <ContentTypePage key={typeId} id={typeId} field={field} />
  },
})
