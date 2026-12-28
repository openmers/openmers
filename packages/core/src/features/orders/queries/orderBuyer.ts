import { sql } from "drizzle-orm"
import { type Platform, sqlStatement } from "../../../platform"
import { jsonRecord } from "./jsonRecord"

/** Who the order goes to and how; admin only, the shop view never carries it. */
export type OrderBuyer = {
  customerId: string
  name: string | null
  /** `null` when the reader may not see personal data. */
  email: string | null
  shippingAddress: Record<string, unknown> | null
  /** `null` when missing or the same as the shipping address. */
  billingAddress: Record<string, unknown> | null
  shippingMethod: string | null
  /** What the buyer filled in for the shop's own apps; empty for a reader without personal data. */
  checkoutFields: { app: string; key: string; label: string; value: string; text?: string }[]
}

const text = (v: unknown) => (typeof v === "string" && v.trim() !== "" ? v : null)

/** The caller has already checked that the admin may read this order. */
export async function orderBuyer(
  platform: Pick<Platform, "batch">,
  input: { orderPublicId: string; withEmail: boolean },
): Promise<OrderBuyer | null> {
  const [rows = []] = await platform.batch([
    sqlStatement(sql`SELECT c."public_id", c."email", c."first_name", c."last_name",
        o."shipping_address", o."billing_address", o."custom_fields",
        (SELECT s."method_name" FROM "order_shipping_lines" s WHERE s."order_id" = o."id"
          ORDER BY s."id" LIMIT 1) AS "method"
      FROM "orders" o JOIN "customers" c ON c."id" = o."customer_id"
      WHERE o."public_id" = ${input.orderPublicId}`),
  ])
  const row = rows[0]
  if (!row) return null
  const { checkout } = jsonRecord(row.custom_fields) ?? {}
  const same = row.billing_address === row.shipping_address
  return {
    customerId: String(row.public_id),
    name: text([row.first_name, row.last_name].filter(Boolean).join(" ")),
    email: input.withEmail ? text(row.email) : null,
    shippingAddress: jsonRecord(row.shipping_address),
    billingAddress: same ? null : jsonRecord(row.billing_address),
    shippingMethod: text(row.method),
    checkoutFields: input.withEmail && Array.isArray(checkout) ? checkout : [],
  }
}
