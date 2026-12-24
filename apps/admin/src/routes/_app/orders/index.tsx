import { createFileRoute } from "@tanstack/react-router"
import { OrdersPage } from "../../../features/orders/OrdersPage"

// The home page links here with `?status=to_ship`, a customer page with `?customer=<id>`.
export const Route = createFileRoute("/_app/orders/")({
  validateSearch: (search: Record<string, unknown>): { status?: "to_ship"; customer?: string } => ({
    ...(search.status === "to_ship" ? { status: "to_ship" } : {}),
    ...(typeof search.customer === "string" ? { customer: search.customer } : {}),
  }),
  component: OrdersPage,
})
