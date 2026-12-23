import { Activity, ListFilter } from "@openmers/ui/icons"
import type { NavItem } from "./nav"

/** Settings entry for per-channel checkout address field modes. */
export const checkoutFieldsNavItem: NavItem = {
  to: "/settings/checkout-fields",
  label: "Checkout",
  permission: "settings:read",
  group: "Settings",
  icon: ListFilter,
}

/** Settings entry for the pixels told what visitors do. */
export const customerEventsNavItem: NavItem = {
  to: "/settings/customer-events",
  label: "Customer events",
  permission: "settings:read",
  group: "Settings",
  icon: Activity,
}
