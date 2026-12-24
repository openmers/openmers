import { createFileRoute } from "@tanstack/react-router"
import { FacetValuePage } from "../../../../../features/facets/FacetValuePage"

export const Route = createFileRoute("/_app/settings/facets/$facetCode/new-value")({
  component: function NewValue() {
    return <FacetValuePage {...Route.useParams()} />
  },
})
