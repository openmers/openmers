import { createFileRoute } from "@tanstack/react-router"
import { ContentTypePage } from "../../../../features/content/ContentTypePage"

export const Route = createFileRoute("/_app/content/$typeId/")({
  component: function ContentTypeRoute() {
    const { typeId } = Route.useParams()
    return <ContentTypePage key={typeId} id={typeId} />
  },
})
