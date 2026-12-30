import { createFileRoute } from "@tanstack/react-router"
import { AppKeysPage } from "../../../../../features/storeApps/AppKeysPage"

export const Route = createFileRoute("/_app/settings/apps/$appKey/keys")({
  component: function Keys() {
    return <AppKeysPage {...Route.useParams()} />
  },
})
