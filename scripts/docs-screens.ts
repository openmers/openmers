import { existsSync, readdirSync } from "node:fs"
import { join } from "node:path"

/** The docs page that explains each screen of the admin. A new screen needs a line, and so a page. */
const SCREENS: Record<string, string> = {
  "agent-drafts": "agent/drafts",
  agents: "agent/agents",
  apps: "settings/(people)/apps",
  automations: "store/(grow)/automations",
  blog: "store/(grow)/blog",
  "blog/comments": "store/(grow)/blog",
  "blog/tags": "store/(grow)/blog",
  campaigns: "store/(grow)/marketing",
  "carts/abandoned": "store/(grow)/abandoned-carts",
  collections: "store/(products)/collections",
  "collections/filter-pages": "store/(products)/collections",
  companies: "store/(customers)/companies",
  content: "store/(grow)/content-types",
  customers: "store/(customers)/customers",
  "customers/groups": "store/(customers)/customer-groups",
  "gift-cards": "store/(prices)/gift-cards",
  home: "start/admin-tour",
  launches: "store/(prices)/launches",
  marketing: "store/(grow)/marketing",
  media: "store/(products)/media",
  "message-templates": "store/(grow)/marketing",
  offers: "store/(sell)/sales-tools",
  orders: "store/(orders)/orders",
  "orders/drafts": "store/(orders)/draft-orders",
  pages: "store/(grow)/content",
  products: "store/(products)/products",
  "products/variants": "store/(products)/variants",
  promotions: "store/(prices)/promotions",
  reports: "store/(grow)/reports",
  returns: "store/(orders)/returns",
  reviews: "store/(customers)/reviews",
  settings: "start/admin-tour",
  "settings/admins": "settings/(people)/access",
  "settings/agent-memory": "agent/memory",
  "settings/agent-usage": "agent/memory",
  "settings/api-keys": "settings/(people)/api-keys",
  "settings/apps": "settings/(people)/apps",
  "settings/apps/drafts": "settings/(people)/apps",
  "settings/apps/store": "settings/(people)/apps",
  "settings/apps/keys": "settings/(people)/apps",
  "settings/apps/versions": "settings/(people)/apps",
  "settings/audit": "features/(control)/audit-log",
  "settings/back-in-stock": "store/(customers)/engagement",
  "settings/cart-reminder": "store/(grow)/abandoned-carts",
  "settings/channels": "settings/(places)/channels",
  "settings/channels/currency": "settings/(places)/channels",
  "settings/checkout-fields": "settings/(selling)/checkout",
  "settings/custom-fields": "store/(products)/custom-fields",
  "settings/customer-events": "settings/(shop)/customer-events",
  "settings/facets": "store/(products)/facets",
  "settings/facets/values": "store/(products)/facets",
  "settings/languages": "settings/(places)/languages",
  "settings/markets": "settings/(places)/markets",
  "settings/menus": "settings/(shop)/menus",
  "settings/notifications": "settings/(shop)/notifications",
  "settings/telegram": "settings/(shop)/telegram",
  "settings/whatsapp": "settings/(shop)/whatsapp",
  "settings/outbox": "settings/(people)/system",
  "settings/payments": "settings/(selling)/payments",
  "settings/policies": "settings/(selling)/policies",
  "settings/prices": "store/(prices)/prices",
  "settings/redirects": "settings/(shop)/redirects",
  "settings/returns": "store/(orders)/returns",
  "settings/roles": "settings/(people)/roles",
  "settings/shipping": "settings/(selling)/shipping",
  "settings/shipping/documents": "settings/(selling)/documents",
  "settings/shipping/estimates": "settings/(selling)/delivery-dates",
  "settings/shipping/rules": "settings/(selling)/delivery-rules",
  "settings/stock": "store/(products)/stock",
  "settings/stock/locations": "store/(products)/stock",
  "settings/store": "settings/(shop)/store-details",
  "settings/system": "settings/(people)/system",
  "settings/tax": "settings/(places)/tax",
  "settings/theme": "settings/(shop)/theme",
  "settings/translations": "settings/(places)/translations",
  "settings/wishlist": "store/(customers)/engagement",
  stock: "store/(products)/stock",
  "stock/count": "store/(products)/stock-count",
  "stock/orders": "store/(products)/purchasing",
  "stock/purchases": "store/(products)/purchasing",
  "stock/suppliers": "store/(products)/purchasing",
  "stock/transfers": "store/(products)/purchasing",
}

/** `products/$productId_/variants/$variantId.tsx` → `products/variants`: a record and its forms belong to the list. */
const screenOf = (file: string) =>
  file
    .replace(/\.tsx$/, "")
    .split("/")
    .filter(
      (part) => !part.startsWith("$") && !/^(index|new|new-value|edit|import|invite)$/.test(part),
    )
    .join("/")

/** What is wrong between the screens of the admin and the pages of the docs. */
export function screenProblems(root: string): string[] {
  const routes = join(root, "apps/admin/src/routes/_app")
  const screens = new Set(
    readdirSync(routes, { recursive: true, encoding: "utf8" })
      .filter((file) => file.endsWith(".tsx") && !file.endsWith(".test.tsx"))
      .map((file) => screenOf(file.replaceAll("\\", "/"))),
  )
  const problems: string[] = []
  for (const screen of screens) {
    const page = SCREENS[screen]
    if (!page)
      problems.push(
        `/admin/${screen} has no docs page: write one, add it to scripts/docs-screens.ts`,
      )
    else if (!existsSync(join(root, "apps/docs/docs", `${page}.mdx`)))
      problems.push(`docs/${page}.mdx is missing, it explains /admin/${screen}`)
  }
  for (const screen of Object.keys(SCREENS))
    if (!screens.has(screen)) problems.push(`scripts/docs-screens.ts: /admin/${screen} is gone`)
  return problems
}
