import { Columns3 } from "@openmers/ui/icons"
import { m } from "../paraglide/messages.js"
import type { NavItem } from "./nav"

/** Settings entry for the shop's own fields on its records. */
export const customFieldsNavItem: NavItem = {
  to: "/settings/custom-fields",
  label: m.custom_fields(),
  permission: "settings:read",
  group: m.settings(),
  icon: Columns3,
}
