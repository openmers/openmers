import { createFileRoute } from "@tanstack/react-router"
import { ImportPricesPage } from "../../../../../features/prices/ImportPricesPage"

export const Route = createFileRoute("/_app/settings/prices/$priceListId/import")({
  component: function Import() {
    return <ImportPricesPage {...Route.useParams()} />
  },
})
