import { createFileRoute } from "@tanstack/react-router"
import { OrdersPage } from "../../../features/orders/OrdersPage"

// The home page links here with `?status=to_ship`, its list of orders to ship.
export const Route = createFileRoute("/_app/orders/")({
  validateSearch: (search: Record<string, unknown>): { status?: "to_ship" } =>
    search.status === "to_ship" ? { status: "to_ship" } : {},
  component: OrdersPage,
})
