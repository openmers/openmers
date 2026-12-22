import type { RoleFormValues } from "./rolesForm"

const edit = (...areas: string[]) => areas.flatMap((area) => [`${area}:read`, `${area}:write`])

/** Starting points for common jobs; the owner can still change every box before saving. */
export const rolePresets: RoleFormValues[] = [
  {
    code: "order-staff",
    name: "Order staff",
    description: "Prepares and ships orders, handles returns.",
    permissions: [...edit("orders"), "products:read", "stock:read", "customers:read"],
  },
  {
    code: "catalog-staff",
    name: "Catalog staff",
    description: "Adds products, prices, stock and pictures.",
    permissions: edit("products", "prices", "stock", "media"),
  },
  {
    code: "customer-support",
    name: "Customer support",
    description: "Answers customers, sees their orders and contact details, moderates reviews.",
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
    name: "Marketing",
    description: "Writes pages and blog posts, runs promotions.",
    permissions: [...edit("pages", "promotions", "media"), "products:read", "reports:read"],
  },
  {
    code: "store-manager",
    name: "Store manager",
    description: "Runs the whole shop except staff accounts, roles and keys.",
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
