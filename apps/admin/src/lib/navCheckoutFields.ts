import { Activity, Globe, Languages, ListFilter } from "@openmers/ui/icons"
import { m } from "../paraglide/messages.js"
import type { NavItem } from "./nav"

/** Settings entry for per-channel checkout address field modes. */
export const checkoutFieldsNavItem: NavItem = {
  to: "/settings/checkout-fields",
  label: m.checkout(),
  permission: "settings:read",
  group: m.settings(),
  icon: ListFilter,
}

/** Settings entry for the languages the shop is offered in. */
export const languagesNavItem: NavItem = {
  to: "/settings/languages",
  label: m.languages(),
  permission: "channels:read",
  group: m.settings(),
  icon: Globe,
}

/** Settings entry for the short shop texts in the shop's other languages. */
export const translationsNavItem: NavItem = {
  to: "/settings/translations",
  label: m.translations(),
  permission: "settings:read",
  group: m.settings(),
  icon: Languages,
}

/** Settings entry for the pixels told what visitors do. */
export const customerEventsNavItem: NavItem = {
  to: "/settings/customer-events",
  label: m.customer_events(),
  permission: "settings:read",
  group: m.settings(),
  icon: Activity,
}
