import { Heading } from "@openmers/ui"
import { CustomerManualGroups } from "./CustomerManualGroups"
import { CustomerSmartGroups } from "./CustomerSmartGroups"

/** Customers → Groups: manual membership and rule-based smart groups on one screen. */
export function CustomerGroupsPage() {
  return (
    <div className="flex flex-col gap-4">
      <Heading level="h2">Customer groups</Heading>
      <CustomerManualGroups />
      <CustomerSmartGroups />
    </div>
  )
}
