import { createFileRoute } from "@tanstack/react-router"
import { TaxRatePage } from "../../../../features/tax/TaxRatePage"

export const Route = createFileRoute("/_app/settings/tax/$zoneId/$categoryCode")({
  component: function Rate() {
    return <TaxRatePage {...Route.useParams()} />
  },
})
