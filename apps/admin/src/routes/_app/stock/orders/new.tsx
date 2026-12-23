import { createFileRoute } from "@tanstack/react-router"
import { StockOrderNewPage } from "../../../../features/stockOrders/StockOrderNewPage"

export const Route = createFileRoute("/_app/stock/orders/new")({
  validateSearch: (search: Record<string, unknown>): { kind?: "purchase" | "transfer" } =>
    search.kind === "purchase" ? { kind: "purchase" } : { kind: "transfer" },
  component: function NewStockOrderRoute() {
    return <StockOrderNewPage kind={Route.useSearch().kind ?? "transfer"} />
  },
})
