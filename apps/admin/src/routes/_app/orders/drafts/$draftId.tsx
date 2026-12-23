import { createFileRoute } from "@tanstack/react-router"
import { DraftOrderPage } from "../../../../features/draftOrders/DraftOrderPage"

export const Route = createFileRoute("/_app/orders/drafts/$draftId")({
  component: function DraftOrderRoute() {
    return <DraftOrderPage id={Route.useParams().draftId} />
  },
})
