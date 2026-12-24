import { Heading } from "@openmers/ui"
import { m } from "../../paraglide/messages.js"
import { CustomerManualGroups } from "./CustomerManualGroups"
import { CustomerSmartGroups } from "./CustomerSmartGroups"

/** Customers → Groups: manual membership and rule-based smart groups on one screen. */
export function CustomerGroupsPage() {
  return (
    <div className="flex flex-col gap-4">
      <Heading level="h2">{m.customer_groups()}</Heading>
      <CustomerManualGroups />
      <CustomerSmartGroups />
    </div>
  )
}
