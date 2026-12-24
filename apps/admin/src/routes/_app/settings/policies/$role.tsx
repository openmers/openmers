import { createFileRoute } from "@tanstack/react-router"
import { PolicyEditPage } from "../../../../features/policies/PolicyEditPage"

export const Route = createFileRoute("/_app/settings/policies/$role")({ component: RouteComponent })

function RouteComponent() {
  const { role } = Route.useParams()
  return <PolicyEditPage key={role} role={role} />
}
