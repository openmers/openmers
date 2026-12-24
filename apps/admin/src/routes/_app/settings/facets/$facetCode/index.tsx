import { createFileRoute } from "@tanstack/react-router"
import { FacetEdit } from "../../../../../features/facets/FacetEdit"

export const Route = createFileRoute("/_app/settings/facets/$facetCode/")({
  component: function Edit() {
    return <FacetEdit code={Route.useParams().facetCode} />
  },
})
