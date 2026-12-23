import { createFileRoute } from "@tanstack/react-router"
import { StockOrdersPage } from "../../../features/stockOrders/StockOrdersPage"

export const Route = createFileRoute("/_app/stock/purchases")({
  component: () => <StockOrdersPage kind="purchase" />,
})
