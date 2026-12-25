import { createFileRoute } from "@tanstack/react-router"
import { DeliveryEstimatesPage } from "../../../../features/shipping/DeliveryEstimatesPage"

export const Route = createFileRoute("/_app/settings/shipping/estimates")({
  component: DeliveryEstimatesPage,
})
