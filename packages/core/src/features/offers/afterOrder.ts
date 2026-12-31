import type { AfterConfig } from "@openmers/contract"
import { sql } from "drizzle-orm"
import { type Platform, sqlStatement } from "../../platform"

/** What decides whether something is offered after an order. */
export type OrderFacts = {
  id: number
  placedAt: number
  /** In the shop's own currency; `null` for an order in another one. */
  total: number | null
  country: string | null
  firstOrder: boolean
  products: string[]
  collections: string[]
  email: string | null
  shippingAddress: Record<string, unknown> | null
  billingAddress: Record<string, unknown> | null
  /** Id of a sales tool and the place of its offer → taken or not. */
  answers: { offerId: number; step: number; accepted: boolean }[]
}

const list = (raw: unknown) => JSON.parse(String(raw ?? "[]")) as string[]
const json = (raw: unknown) =>
  typeof raw === "string" ? (JSON.parse(raw) as Record<string, unknown> | null) : null

/** `null` for an unknown or cancelled order, and for another customer's when `customerId` is given. */
export async function loadOrderFacts(
  p: Pick<Platform, "batch">,
  input: { orderPublicId: string; channelId: number; customerId?: number },
): Promise<OrderFacts | null> {
  const mine =
    input.customerId === undefined ? sql`` : sql` AND o."customer_id" = ${input.customerId}`
  const of = sql`FROM "orders" o WHERE o."public_id" = ${input.orderPublicId}
    AND o."channel_id" = ${input.channelId} AND o."state" <> 'cancelled'${mine}`
  const lines = sql`FROM "order_lines" l JOIN "product_variants" v ON v."id" = l."variant_id"
    JOIN "products" p ON p."id" = v."product_id"`
  const [rows = [], answers = []] = await p.batch([
    sqlStatement(sql`SELECT o."id", o."placed_at", o."total_gross", o."currency",
        o."shipping_address", o."billing_address",
        (SELECT "default_currency" FROM "channels" WHERE "id" = o."channel_id") AS "own_currency",
        (SELECT "email" FROM "customers" WHERE "id" = o."customer_id") AS "email",
        NOT EXISTS (SELECT 1 FROM "orders" e WHERE e."customer_id" = o."customer_id"
          AND e."id" < o."id" AND e."state" <> 'cancelled') AS "first_order",
        (SELECT json_group_array(DISTINCT p."public_id") ${lines}
          WHERE l."order_id" = o."id") AS "products",
        (SELECT json_group_array(DISTINCT c."public_id") ${lines}
          JOIN "collection_variants" cv ON cv."variant_id" = v."id"
          JOIN "collections" c ON c."id" = cv."collection_id"
          WHERE l."order_id" = o."id") AS "collections" ${of}`),
    sqlStatement(sql`SELECT "offer_id", "step", "accepted" FROM "offer_answers"
      WHERE "order_id" = (SELECT o."id" ${of})`),
  ])
  const [row] = rows
  if (!row) return null
  const address = json(row.shipping_address)
  return {
    id: Number(row.id),
    placedAt: Number(row.placed_at),
    total: row.currency === row.own_currency ? Number(row.total_gross) : null,
    country: address?.country_code ? String(address.country_code) : null,
    firstOrder: Number(row.first_order) === 1,
    products: list(row.products),
    collections: list(row.collections),
    email: row.email === null ? null : String(row.email),
    shippingAddress: address,
    billingAddress: json(row.billing_address),
    answers: answers.map((one) => ({
      offerId: Number(one.offer_id),
      step: Number(one.step),
      accepted: Number(one.accepted) === 1,
    })),
  }
}

/** Whether the order is one the sales tool waits for, and still fresh enough. */
export function followsOrder(config: AfterConfig, order: OrderFacts, now: number): boolean {
  const { products, collections, minAmount, customers, countries, minutes } = config
  if (now >= order.placedAt + minutes * 60_000) return false
  if (minAmount > 0 && (order.total === null || order.total < minAmount)) return false
  if (customers !== "all" && (customers === "new") !== order.firstOrder) return false
  if (countries.length > 0 && !(order.country && countries.includes(order.country))) return false
  if (products.length + collections.length === 0) return true
  return (
    order.products.some((id) => products.includes(id)) ||
    order.collections.some((id) => collections.includes(id))
  )
}
