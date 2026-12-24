import { ScrollText } from "@openmers/ui/icons"
import { m } from "../paraglide/messages.js"
import type { NavItem } from "./nav"

export const agentDraftsNavItem: NavItem = {
  to: "/agent-drafts",
  label: m.agent_drafts(),
  permission: "agent:use",
  group: m.settings(),
  icon: ScrollText,
}
