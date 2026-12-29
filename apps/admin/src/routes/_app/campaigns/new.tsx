import { createFileRoute } from "@tanstack/react-router"
import { NewCampaignPage } from "../../../features/campaigns/CampaignPage"

const text = (value: unknown) => (typeof value === "string" && value ? value : undefined)

export const Route = createFileRoute("/_app/campaigns/new")({
  validateSearch: (search: Record<string, unknown>): { from?: string; group?: string } => ({
    from: text(search.from),
    group: text(search.group),
  }),
  component: function NewCampaignRoute() {
    return <NewCampaignPage {...Route.useSearch()} />
  },
})
