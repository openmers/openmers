import { createFileRoute } from "@tanstack/react-router"
import { EntityFieldsPage } from "../../../../../features/customFields/EntityFieldsPage"

export const Route = createFileRoute("/_app/settings/custom-fields/$entity/")({
  component: function Entity() {
    return <EntityFieldsPage {...Route.useParams()} />
  },
})
