import { createFileRoute } from "@tanstack/react-router"
import { isOfferKind } from "../../../../features/offers/kinds"
import { NewOfferPage } from "../../../../features/offers/NewOfferPage"
import { NotFound } from "../../../../features/shell/NotFound"

export const Route = createFileRoute("/_app/offers/$kind/new")({
  component: function NewOfferRoute() {
    const { kind } = Route.useParams()
    return isOfferKind(kind) ? <NewOfferPage kind={kind} /> : <NotFound />
  },
})
