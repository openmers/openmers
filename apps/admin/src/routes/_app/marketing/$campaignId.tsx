import { createFileRoute } from "@tanstack/react-router"
import { MarketingCampaignPage } from "../../../features/marketing/MarketingCampaignPage"

export const Route = createFileRoute("/_app/marketing/$campaignId")({
  component: function MarketingCampaignRoute() {
    const { campaignId } = Route.useParams()
    return <MarketingCampaignPage key={campaignId} id={campaignId} />
  },
})
