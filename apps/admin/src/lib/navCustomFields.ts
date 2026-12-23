import { Columns3 } from "@openmers/ui/icons"
import type { NavItem } from "./nav"

/** Settings entry for the shop's own fields on its records. */
export const customFieldsNavItem: NavItem = {
  to: "/settings/custom-fields",
  label: "Custom fields",
  permission: "settings:read",
  group: "Settings",
  icon: Columns3,
}
