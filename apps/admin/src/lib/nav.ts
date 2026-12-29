import {
  Activity,
  Columns3,
  FileText,
  House,
  Inbox,
  type LucideIcon,
  Newspaper,
  Package,
  Percent,
  ScrollText,
  Users,
} from "@openmers/ui/icons"
import { m } from "../paraglide/messages.js"
import { agentDraftsNavItem } from "./navAgentDrafts"
import {
  checkoutFieldsNavItem,
  customerEventsNavItem,
  languagesNavItem,
  translationsNavItem,
} from "./navCheckoutFields"
import { customFieldsNavItem } from "./navCustomFields"
import { policiesNavItem } from "./navPolicies"
import { coreSettingsNavItems } from "./navSettings"
/** Sidebar entry; `permission` hides it when missing (API enforces); `group` titles a run of entries. */
export type NavItem = {
  to: string
  label: string
  permission?: string
  /** Checked against permissions held on all channels, not just the request channel. */
  global?: boolean
  group?: string
  icon?: LucideIcon
  children?: NavItem[]
}
export const SETTINGS_GROUP = m.settings()
/** Nav registry: core entries; built-in apps append to this list later (extension registry). */
const coreNavItems: NavItem[] = [
  { to: "/home", label: m.home(), icon: House },
  { to: "/agents", label: m.agents(), permission: "agent:use", icon: ScrollText },
  {
    to: "/products",
    label: m.products(),
    permission: "products:read",
    icon: Package,
    children: [
      { to: "/collections", label: m.collections(), permission: "products:read" },
      { to: "/stock", label: m.stock(), permission: "stock:read" },
      { to: "/stock/transfers", label: m.transfers(), permission: "stock:read" },
      { to: "/stock/purchases", label: m.purchase_orders(), permission: "stock:read" },
      { to: "/stock/suppliers", label: m.suppliers(), permission: "stock:read" },
      { to: "/gift-cards", label: m.gift_cards(), permission: "customers:read" },
      { to: "/reviews", label: m.reviews(), permission: "reviews:moderate" },
    ],
  },
  {
    to: "/pages",
    label: m.pages(),
    permission: "pages:read",
    icon: FileText,
    children: [{ to: "/content", label: m.content_types(), permission: "pages:read" }],
  },
  {
    to: "/blog",
    label: m.blog(),
    permission: "pages:read",
    icon: Newspaper,
    children: [
      { to: "/blog/comments", label: m.comments(), permission: "pages:read" },
      { to: "/blog/tags", label: m.tags(), permission: "pages:read" },
    ],
  },
  { to: "/media", label: m.media(), permission: "media:read", icon: Columns3 },
  {
    to: "/promotions",
    label: m.promotions(),
    permission: "promotions:read",
    icon: Percent,
    children: [
      { to: "/launches", label: m.launches(), permission: "promotions:read" },
      { to: "/marketing", label: m.marketing_campaigns(), permission: "promotions:read" },
      { to: "/campaigns", label: m.e_mail_campaigns(), permission: "customers:read" },
      { to: "/automations", label: m.automations(), permission: "customers:read" },
      { to: "/message-templates", label: m.tpl_title(), permission: "customers:read" },
    ],
  },
  {
    to: "/orders",
    label: m.orders(),
    permission: "orders:read",
    icon: Inbox,
    children: [
      { to: "/orders/drafts", label: m.draft_orders_2(), permission: "orders:read" },
      { to: "/returns", label: m.returns(), permission: "orders:read" },
      { to: "/carts/abandoned", label: m.abandoned_carts(), permission: "customers:read" },
    ],
  },
  {
    to: "/customers",
    label: m.customers(),
    permission: "customers:read",
    icon: Users,
    children: [
      { to: "/companies", label: m.companies(), permission: "customers:read", global: true },
    ],
  },
  { to: "/reports", label: m.reports(), permission: "reports:read", icon: Activity },
]
export const navItems: NavItem[] = [
  ...coreNavItems,
  ...coreSettingsNavItems,
  agentDraftsNavItem,
  checkoutFieldsNavItem,
  customerEventsNavItem,
  customFieldsNavItem,
  languagesNavItem,
  translationsNavItem,
  policiesNavItem,
]
