import { m } from "../../paraglide/messages.js"
import type { RoleFormValues } from "./rolesForm"

const edit = (...areas: string[]) => areas.flatMap((area) => [`${area}:read`, `${area}:write`])

/** Starting points for common jobs; the owner can still change every box before saving. */
export const rolePresets: RoleFormValues[] = [
  {
    code: "order-staff",
    name: m.order_staff(),
    description: m.prepares_and_ships_orders_handles_returns(),
    permissions: [...edit("orders"), "products:read", "stock:read", "customers:read"],
  },
  {
    code: "catalog-staff",
    name: m.catalog_staff(),
    description: m.adds_products_prices_stock_and_pictures(),
    permissions: edit("products", "prices", "stock", "media"),
  },
  {
    code: "customer-support",
    name: m.customer_support(),
    description: m.answers_customers_sees_their_orders_and_contact_details(),
    permissions: [
      ...edit("customers"),
      "customers:read_pii",
      ...edit("orders"),
      "products:read",
      "reviews:moderate",
    ],
  },
  {
    code: "marketing",
    name: m.marketing(),
    description: m.writes_pages_and_blog_posts_runs_promotions(),
    permissions: [...edit("pages", "promotions", "media"), "products:read", "reports:read"],
  },
  {
    code: "store-manager",
    name: m.store_manager(),
    description: m.runs_the_whole_shop_except_staff_accounts_roles(),
    permissions: [
      ...edit(
        "orders",
        "products",
        "prices",
        "stock",
        "media",
        "customers",
        "pages",
        "promotions",
        "settings",
      ),
      "customers:read_pii",
      "channels:read",
      "reports:read",
      "reviews:moderate",
    ],
  },
]

/** Preset values limited to the permissions this installation knows. */
export function fromPreset(code: string, known: readonly string[]): RoleFormValues | undefined {
  const preset = rolePresets.find((item) => item.code === code)
  return (
    preset && {
      ...preset,
      permissions: preset.permissions.filter((permission) => known.includes(permission)),
    }
  )
}
