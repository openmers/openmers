import { createFileRoute } from "@tanstack/react-router"
import { EditPriceListPage } from "../../../../../features/prices/EditPriceListPage"

export const Route = createFileRoute("/_app/settings/prices/$priceListId/edit")({
  component: function Edit() {
    return <EditPriceListPage {...Route.useParams()} />
  },
})
