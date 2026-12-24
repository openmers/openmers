import { createFileRoute } from "@tanstack/react-router"
import { FacetValuePage } from "../../../../../../features/facets/FacetValuePage"

export const Route = createFileRoute("/_app/settings/facets/$facetCode/values/$code")({
  component: function Value() {
    return <FacetValuePage {...Route.useParams()} />
  },
})
