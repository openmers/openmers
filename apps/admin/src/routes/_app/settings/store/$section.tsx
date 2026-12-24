import { createFileRoute } from "@tanstack/react-router"
import { StoreSettingsPage } from "../../../../features/store/StoreSettingsPage"

export const Route = createFileRoute("/_app/settings/store/$section")({
  component: function Section() {
    return <StoreSettingsPage {...Route.useParams()} />
  },
})
