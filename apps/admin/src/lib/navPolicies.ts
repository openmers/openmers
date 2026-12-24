import { ScrollText } from "@openmers/ui/icons"
import type { NavItem } from "./nav"

export const policiesNavItem: NavItem = {
  to: "/settings/policies",
  label: "Policies",
  permission: "pages:read",
  group: "Settings",
  icon: ScrollText,
}
