import { createFileRoute } from "@tanstack/react-router"
import { CheckoutFieldsPage } from "../../../features/checkoutFields/CheckoutFieldsPage"

export const Route = createFileRoute("/_app/settings/checkout-fields")({
  component: CheckoutFieldsPage,
})
