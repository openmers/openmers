import { createFileRoute } from "@tanstack/react-router"
import { StockOrderPage } from "../../../../features/stockOrders/StockOrderPage"

export const Route = createFileRoute("/_app/stock/orders/$stockOrderId")({
  component: function StockOrderRoute() {
    return <StockOrderPage id={Route.useParams().stockOrderId} />
  },
})
