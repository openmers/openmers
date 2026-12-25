import { createFileRoute } from "@tanstack/react-router"
import { MarketingCampaignPage } from "../../../features/marketing/MarketingCampaignPage"

export const Route = createFileRoute("/_app/marketing/new")({
  validateSearch: (search: Record<string, unknown>): { code?: string } =>
    typeof search.code === "string" && search.code ? { code: search.code } : {},
  component: function NewMarketingCampaignRoute() {
    return <MarketingCampaignPage code={Route.useSearch().code} />
  },
})
