import { createFileRoute } from "@tanstack/react-router"
import { PoliciesPage } from "../../../../features/policies/PoliciesPage"

export const Route = createFileRoute("/_app/settings/policies/$role")({ component: RouteComponent })

function RouteComponent() {
  const { role } = Route.useParams()
  return <PoliciesPage role={role} />
}
