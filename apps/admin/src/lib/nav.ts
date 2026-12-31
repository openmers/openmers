import {
  ChartColumn,
  FileText,
  House,
  Image,
  type LucideIcon,
  Megaphone,
  Newspaper,
  Package,
  Percent,
  ShoppingBag,
  Sparkles,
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
const SALES = m.nav_sales()
const CONTENT = m.content()
/** Nav registry: core entries; built-in apps append to this list later (extension registry). */
const coreNavItems: NavItem[] = [
  { to: "/home", label: m.home(), icon: House },
  { to: "/agents", label: m.agents(), permission: "agent:use", icon: Sparkles },
  {
    to: "/orders",
    label: m.orders(),
    permission: "orders:read",
    group: SALES,
    icon: ShoppingBag,
    children: [
      { to: "/orders/drafts", label: m.draft_orders_2(), permission: "orders:read" },
      { to: "/returns", label: m.returns(), permission: "orders:read" },
      { to: "/carts/abandoned", label: m.abandoned_carts(), permission: "customers:read" },
    ],
  },
  {
    to: "/products",
    label: m.products(),
    permission: "products:read",
    group: SALES,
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
    to: "/customers",
    label: m.customers(),
    permission: "customers:read",
    group: SALES,
    icon: Users,
    children: [
      { to: "/companies", label: m.companies(), permission: "customers:read", global: true },
    ],
  },
  {
    to: "/promotions",
    label: m.promotions(),
    permission: "promotions:read",
    group: SALES,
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
    to: "/offers",
    label: m.offers_title(),
    permission: "promotions:read",
    group: SALES,
    icon: Megaphone,
    children: [
      { to: "/offers/banner", label: m.offers_banners(), permission: "promotions:read" },
      { to: "/offers/bundle", label: m.offers_bundles(), permission: "promotions:read" },
      { to: "/offers/upsell", label: m.offers_upsells(), permission: "promotions:read" },
      { to: "/offers/gift", label: m.offers_gifts(), permission: "promotions:read" },
      { to: "/offers/popup", label: m.offers_popups(), permission: "promotions:read" },
      { to: "/offers/after", label: m.offers_afters(), permission: "promotions:read" },
      { to: "/offers/cart", label: m.offers_carts(), permission: "promotions:read" },
    ],
  },
  {
    to: "/pages",
    label: m.pages(),
    permission: "pages:read",
    group: CONTENT,
    icon: FileText,
    children: [{ to: "/content", label: m.content_types(), permission: "pages:read" }],
  },
  {
    to: "/blog",
    label: m.blog(),
    permission: "pages:read",
    group: CONTENT,
    icon: Newspaper,
    children: [
      { to: "/blog/comments", label: m.comments(), permission: "pages:read" },
      { to: "/blog/tags", label: m.tags(), permission: "pages:read" },
    ],
  },
  { to: "/media", label: m.media(), permission: "media:read", group: CONTENT, icon: Image },
  {
    to: "/reports",
    label: m.reports(),
    permission: "reports:read",
    group: m.nav_insights(),
    icon: ChartColumn,
  },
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
