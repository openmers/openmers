import { createFileRoute } from "@tanstack/react-router"
import { isOfferKind } from "../../../../features/offers/kinds"
import { OfferListPage } from "../../../../features/offers/OfferListPage"
import { NotFound } from "../../../../features/shell/NotFound"

export const Route = createFileRoute("/_app/offers/$kind/")({
  component: function OfferListRoute() {
    const { kind } = Route.useParams()
    return isOfferKind(kind) ? <OfferListPage kind={kind} /> : <NotFound />
  },
})
