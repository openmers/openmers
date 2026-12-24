import { ScrollText } from "@openmers/ui/icons"
import { m } from "../paraglide/messages.js"
import type { NavItem } from "./nav"

export const policiesNavItem: NavItem = {
  to: "/settings/policies",
  label: m.policies(),
  permission: "pages:read",
  group: m.settings(),
  icon: ScrollText,
}
