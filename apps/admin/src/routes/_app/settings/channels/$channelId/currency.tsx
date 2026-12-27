import { createFileRoute } from "@tanstack/react-router"
import { DefaultCurrencyPage } from "../../../../../features/channels/DefaultCurrencyPage"

export const Route = createFileRoute("/_app/settings/channels/$channelId/currency")({
  component: function DefaultCurrencyRoute() {
    return <DefaultCurrencyPage id={Route.useParams().channelId} />
  },
})
