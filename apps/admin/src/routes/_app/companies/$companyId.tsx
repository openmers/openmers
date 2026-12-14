import { createFileRoute } from "@tanstack/react-router"
import { CompanyDetail } from "../../../features/companies/CompanyDetail"

export const Route = createFileRoute("/_app/companies/$companyId")({
  component: function CompanyRoute() {
    const { companyId } = Route.useParams()
    return <CompanyDetail id={companyId} />
  },
})
