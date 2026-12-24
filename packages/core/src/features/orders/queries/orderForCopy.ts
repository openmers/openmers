import { orders } from "@openmers/db"
import { sql } from "drizzle-orm"
import { type Platform, sqlStatement } from "../../../platform"
import { jsonRecord } from "./jsonRecord"

export type OrderForCopy = {
  number: string
  currency: string
  customerId: string
  shippingAddress: Record<string, unknown> | null
  billingAddress: Record<string, unknown> | null
  shippingMethodId: number | null
  lines: {
    id: string
    variantId: number
    /** Sold in this channel now, so the shop has a price for it. */
    onSale: boolean
    name: string
    physical: boolean
    quantity: number
    /** Price of one as the shop writes prices: with tax when its prices include it. */
    unitPrice: number
  }[]
}

/** What a new draft takes over from an order. The caller has checked that it may be read. */
export async function orderForCopy(
  p: Pick<Platform, "batch">,
  input: { orderPublicId: string; channelId: number },
): Promise<OrderForCopy | null> {
  const where = sql`${orders}."public_id" = ${input.orderPublicId}
    AND ${orders}."channel_id" = ${input.channelId}`
  const [head = [], lines = []] = await p.batch([
    sqlStatement(sql`SELECT "orders"."number", "orders"."currency", "orders"."shipping_address",
        "orders"."billing_address", c."public_id" AS "customer",
        (SELECT s."shipping_method_id" FROM "order_shipping_lines" s
          WHERE s."order_id" = "orders"."id" ORDER BY s."id" LIMIT 1) AS "method"
      FROM "orders" JOIN "customers" c ON c."id" = "orders"."customer_id" WHERE ${where}`),
    // free items hang on a hidden product and carry their own name and price
    sqlStatement(sql`SELECT l."public_id", l."variant_id", l."name", l."quantity", l."fulfillment_type",
        CASE WHEN h."prices_include_tax" = 1 THEN l."unit_price_gross" ELSE l."unit_price_net" END
          AS "price",
        EXISTS (SELECT 1 FROM "product_variants" v JOIN "products" p ON p."id" = v."product_id"
          JOIN "variant_channels" vc ON vc."variant_id" = v."id"
            AND vc."channel_id" = "orders"."channel_id"
          JOIN "product_channels" pc ON pc."product_id" = p."id"
            AND pc."channel_id" = "orders"."channel_id"
          WHERE v."id" = l."variant_id" AND v."deleted_at" IS NULL AND p."deleted_at" IS NULL
            AND v."sku" NOT IN ('CUSTOM-ITEM', 'CUSTOM-SERVICE')) AS "on_sale"
      FROM "order_lines" l JOIN "orders" ON "orders"."id" = l."order_id"
      JOIN "channels" h ON h."id" = "orders"."channel_id" WHERE ${where} ORDER BY l."id"`),
  ])
  const o = head[0]
  if (!o) return null
  return {
    number: String(o.number),
    currency: String(o.currency),
    customerId: String(o.customer),
    shippingAddress: jsonRecord(o.shipping_address),
    billingAddress: jsonRecord(o.billing_address),
    shippingMethodId: o.method == null ? null : Number(o.method),
    lines: lines.map((l) => ({
      id: String(l.public_id),
      variantId: Number(l.variant_id),
      onSale: Number(l.on_sale) === 1,
      name: String(l.name),
      physical: l.fulfillment_type === "physical",
      quantity: Number(l.quantity),
      unitPrice: Number(l.price),
    })),
  }
}
