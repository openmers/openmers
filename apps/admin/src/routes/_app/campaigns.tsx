import { createFileRoute } from "@tanstack/react-router"
import { CampaignsPage } from "../../features/campaigns/CampaignsPage"

export const Route = createFileRoute("/_app/campaigns")({
  validateSearch: (search: Record<string, unknown>): { group?: string } =>
    typeof search.group === "string" && search.group ? { group: search.group } : {},
  component: function CampaignsRoute() {
    const { group } = Route.useSearch()
    return <CampaignsPage key={group} group={group} />
  },
})
