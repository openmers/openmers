import { createFileRoute } from "@tanstack/react-router"
import { DraftReviewPage } from "../../../../../features/storeApps/DraftReviewPage"

export const Route = createFileRoute("/_app/settings/apps/drafts/$draftId")({
  component: function DraftRoute() {
    const { draftId } = Route.useParams()
    return <DraftReviewPage key={draftId} id={draftId} />
  },
})
