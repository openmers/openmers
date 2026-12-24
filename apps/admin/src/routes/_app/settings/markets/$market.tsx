import { createFileRoute } from "@tanstack/react-router"
import { MarketsPage } from "../../../../features/markets/MarketsPage"

export const Route = createFileRoute("/_app/settings/markets/$market")({
  component: function Opened() {
    return <MarketsPage {...Route.useParams()} />
  },
})
