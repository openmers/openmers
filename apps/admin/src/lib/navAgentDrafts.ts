import { ScrollText } from "@openmers/ui/icons"
import type { NavItem } from "./nav"

export const agentDraftsNavItem: NavItem = {
  to: "/agent-drafts",
  label: "Agent drafts",
  permission: "agent:use",
  group: "Settings",
  icon: ScrollText,
}
