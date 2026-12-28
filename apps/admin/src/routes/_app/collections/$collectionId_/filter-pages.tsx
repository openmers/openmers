import { createFileRoute } from "@tanstack/react-router"
import { FilterPages } from "../../../../features/collections/FilterPages"

export const Route = createFileRoute("/_app/collections/$collectionId_/filter-pages")({
  component: function FilterPagesRoute() {
    return <FilterPages publicId={Route.useParams().collectionId} />
  },
})
