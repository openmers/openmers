import { createFileRoute } from "@tanstack/react-router"
import { CampaignPage } from "../../../features/campaigns/CampaignPage"

export const Route = createFileRoute("/_app/campaigns/$campaignId")({
  component: function CampaignRoute() {
    const { campaignId } = Route.useParams()
    return <CampaignPage key={campaignId} id={campaignId} />
  },
})
