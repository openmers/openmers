import { createFileRoute } from "@tanstack/react-router"
import { DeliveryRulePage } from "../../../../../features/shipping/DeliveryRulePage"

export const Route = createFileRoute("/_app/settings/shipping/rules/$ruleId")({
  component: function DeliveryRuleRoute() {
    const { ruleId } = Route.useParams()
    return <DeliveryRulePage key={ruleId} id={ruleId} />
  },
})
