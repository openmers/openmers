import {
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
import { agentDraftsNavItem } from "./navAgentDrafts"
import { checkoutFieldsNavItem, customerEventsNavItem } from "./navCheckoutFields"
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
export const SETTINGS_GROUP = "Settings"
/** Nav registry: core entries; built-in apps append to this list later (extension registry). */
const coreNavItems: NavItem[] = [
  { to: "/home", label: "Home", icon: House },
  { to: "/agents", label: "Agents", permission: "agent:use", icon: ScrollText },
  {
    to: "/products",
    label: "Products",
    permission: "products:read",
    icon: Package,
    children: [
      { to: "/collections", label: "Collections", permission: "products:read" },
      { to: "/stock", label: "Stock", permission: "stock:read" },
      { to: "/stock/transfers", label: "Transfers", permission: "stock:read" },
      { to: "/stock/purchases", label: "Purchase orders", permission: "stock:read" },
      { to: "/stock/suppliers", label: "Suppliers", permission: "stock:read" },
      { to: "/gift-cards", label: "Gift cards", permission: "customers:read" },
      { to: "/reviews", label: "Reviews", permission: "reviews:moderate" },
    ],
  },
  {
    to: "/pages",
    label: "Pages",
    permission: "pages:read",
    icon: FileText,
    children: [{ to: "/content", label: "Content types", permission: "pages:read" }],
  },
  {
    to: "/blog",
    label: "Blog",
    permission: "pages:read",
    icon: Newspaper,
    children: [
      { to: "/blog/comments", label: "Comments", permission: "pages:read" },
      { to: "/blog/tags", label: "Tags", permission: "pages:read" },
    ],
  },
  { to: "/media", label: "Media", permission: "media:read", icon: Columns3 },
  {
    to: "/promotions",
    label: "Promotions",
    permission: "promotions:read",
    icon: Percent,
    children: [
      { to: "/campaigns", label: "E-mail campaigns", permission: "customers:read" },
      { to: "/automations", label: "Automations", permission: "customers:read" },
    ],
  },
  {
    to: "/orders",
    label: "Orders",
    permission: "orders:read",
    icon: Inbox,
    children: [
      { to: "/orders/drafts", label: "Draft orders", permission: "orders:read" },
      { to: "/returns", label: "Returns", permission: "orders:read" },
      { to: "/carts/abandoned", label: "Abandoned carts", permission: "customers:read" },
    ],
  },
  {
    to: "/customers",
    label: "Customers",
    permission: "customers:read",
    icon: Users,
    children: [
      { to: "/companies", label: "Companies", permission: "customers:read", global: true },
    ],
  },
]
export const navItems: NavItem[] = [
  ...coreNavItems,
  ...coreSettingsNavItems,
  agentDraftsNavItem,
  checkoutFieldsNavItem,
  customerEventsNavItem,
  customFieldsNavItem,
  policiesNavItem,
]
