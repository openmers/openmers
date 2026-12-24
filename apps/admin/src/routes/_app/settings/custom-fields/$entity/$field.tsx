import { createFileRoute } from "@tanstack/react-router"
import { EntityFieldsPage } from "../../../../../features/customFields/EntityFieldsPage"

export const Route = createFileRoute("/_app/settings/custom-fields/$entity/$field")({
  component: function Opened() {
    return <EntityFieldsPage {...Route.useParams()} />
  },
})
