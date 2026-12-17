import { ListFilter } from "@openmers/ui/icons"
import type { NavItem } from "./nav"

/** Settings entry for per-channel checkout address field modes. */
export const checkoutFieldsNavItem: NavItem = {
  to: "/settings/checkout-fields",
  label: "Checkout fields",
  permission: "settings:read",
  group: "Settings",
  icon: ListFilter,
}
