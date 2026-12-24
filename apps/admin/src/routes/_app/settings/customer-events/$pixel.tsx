import { createFileRoute } from "@tanstack/react-router"
import { CustomerEventsPage } from "../../../../features/customerEvents/CustomerEventsPage"

export const Route = createFileRoute("/_app/settings/customer-events/$pixel")({
  component: function Opened() {
    return <CustomerEventsPage {...Route.useParams()} />
  },
})
