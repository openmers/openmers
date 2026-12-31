import { createFileRoute } from "@tanstack/react-router"
import { OfferPage } from "../../../../features/offers/OfferPage"

export const Route = createFileRoute("/_app/offers/$kind/$offerId")({
  component: function OfferRoute() {
    const { offerId } = Route.useParams()
    return <OfferPage key={offerId} offerId={offerId} />
  },
})
