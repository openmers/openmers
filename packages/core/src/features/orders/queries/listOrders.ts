import { orders } from "@openmers/db"
import { type SQL, sql } from "drizzle-orm"
import { escapeLike } from "../../../lib/like"
import { type AtomicStatement, type Platform, sqlStatement } from "../../../platform"
import { allowAllScope, type CompiledScope, withScope } from "../../auth"
import { OrderError, type OrderState } from "../types"

export type OrderSummary = {
  publicId: string
  number: string
  state: string
  paymentStatus: string
  fulfillmentStatus: string
  currency: string
  totalGross: number
  hasPersonalization: boolean
  /** Stock could not be reserved at checkout; the order holds nothing. */
  stockException: boolean
  placedAt: number
  /** Name on the parcel or on the customer record; admin lists only (`withBuyer`). */
  buyer?: string | null
  /** Shipping is stopped for now; admin lists only (`withBuyer`). */
  onHold?: boolean
  /** Set for an order that is paid later; admin lists only (`withBuyer`). */
  paymentDueAt?: number | null
}

export type ListOrdersInput = {
  channelId: number
  /** Shop: own orders only (`orders_customer_placed_idx`); admin: whole channel. */
  customerId?: number
  /** One customer by public id; the admin list asked for from the customer page. */
  customer?: string
  state?: OrderState
  personalized?: boolean
  /** Only open orders with something left to ship. */
  toShip?: boolean
  /** Only orders whose shipping is stopped for now. */
  onHold?: boolean
  /** Only unpaid orders that were due before this epoch ms. */
  dueBefore?: number
  /** Order number prefix; also a customer e-mail substring when `searchEmail` is set. */
  q?: string
  /** Admin holds `customers:read_pii`; without it `q` never touches customer e-mails. */
  searchEmail?: boolean
  /** Condition on `customers` (the admin's customers record policy) the e-mail search is limited to. */
  customerScoped?: SQL
  /** Placed-at range in epoch ms: `from` inclusive, `to` exclusive. */
  from?: number
  to?: number
  /** Only orders whose `updated_at` is at or after this epoch ms (changed recently). */
  updatedSince?: number
  /** Exact tag match through `order_tags_tag_idx`; trimmed + lowercased. */
  tag?: string
  /** Adds the buyer name; the shop list goes without. */
  withBuyer?: boolean
  cursor?: string
  limit?: number
  /** Admin record-level policy; absent means an unrestricted shop/owner query. */
  scope?: CompiledScope
}

export const ORDER_PAGE_MAX = 100

type Cursor = [placedAt: number, id: number]

// base64url over UTF-8 with web APIs only (Workers and Node), same shape as the catalog cursor
function encode(c: Cursor): string {
  return btoa(JSON.stringify(c)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "")
}

function decode(value: string): Cursor {
  try {
    const parsed: unknown = JSON.parse(atob(value.replaceAll("-", "+").replaceAll("_", "/")))
    if (
      Array.isArray(parsed) &&
      parsed.length === 2 &&
      parsed.every((n) => Number.isSafeInteger(n))
    ) {
      return parsed as Cursor
    }
  } catch {}
  throw new OrderError("INVALID_INPUT", "invalid cursor")
}

const trimmed = (first: SQL, last: SQL) =>
  sql`nullif(trim(coalesce(${first}, '') || ' ' || coalesce(${last}, '')), '')`

/** Guests often have no name on their record, so the parcel's name comes first. */
const buyerSql = sql`, coalesce(
  CASE WHEN json_valid("shipping_address") THEN ${trimmed(
    sql`json_extract("shipping_address", '$.firstName')`,
    sql`json_extract("shipping_address", '$.lastName')`,
  )} END,
  (SELECT ${trimmed(sql`c."first_name"`, sql`c."last_name"`)} FROM "customers" c
    WHERE c."id" = "orders"."customer_id")) AS "buyer"`

/**
 * Newest first, keyset on `(placed_at, id)`: the customer list walks `orders_customer_placed_idx`,
 * the admin list `orders_channel_placed_idx` (no full scan, see the query plan test). State and
 * personalization filters narrow the index walk; `limit + 1` rows tell whether a next page exists.
 */
export function listOrdersQuery(input: ListOrdersInput): AtomicStatement {
  const limit = Math.min(Math.max(1, Math.trunc(input.limit ?? 50)), ORDER_PAGE_MAX)
  const where = [
    input.customerId !== undefined
      ? sql`"customer_id" = ${input.customerId} AND "channel_id" = ${input.channelId}`
      : sql`"channel_id" = ${input.channelId}`,
  ]
  if (input.customer) {
    where.push(
      sql`"customer_id" = (SELECT "id" FROM "customers" WHERE "public_id" = ${input.customer})`,
    )
  }
  if (input.state) where.push(sql`"state" = ${input.state}`)
  if (input.personalized !== undefined) {
    where.push(sql`"has_personalization" = ${input.personalized ? 1 : 0}`)
  }
  if (input.toShip) {
    where.push(
      sql`"state" = 'placed' AND "payment_status" <> 'refunded'
        AND "fulfillment_status" IN ('unfulfilled', 'partially_fulfilled') AND "held_at" IS NULL`,
    )
  }
  if (input.onHold) where.push(sql`"state" = 'placed' AND "held_at" IS NOT NULL`)
  if (input.dueBefore !== undefined) {
    where.push(sql`"payment_due_at" < ${input.dueBefore}
      AND "payment_status" = 'awaiting' AND "state" <> 'cancelled'`)
  }
  if (input.from !== undefined) where.push(sql`"placed_at" >= ${input.from}`)
  if (input.to !== undefined) where.push(sql`"placed_at" < ${input.to}`)
  if (input.updatedSince !== undefined) where.push(sql`"updated_at" >= ${input.updatedSince}`)
  const tag = input.tag?.trim().toLowerCase()
  if (tag) {
    where.push(sql`"id" IN (SELECT "order_id" FROM "order_tags" WHERE "tag" = ${tag})`)
  }
  const term = input.q?.trim().slice(0, 100)
  if (term) {
    const escaped = escapeLike(term)
    const number = sql`"number" LIKE ${`${escaped}%`} ESCAPE '\\'`
    // Correlated per order row on the customers PK, so the channel index walk stays the driver.
    where.push(
      input.searchEmail
        ? sql`(${number} OR EXISTS (SELECT 1 FROM "customers" WHERE "customers"."id" = "orders"."customer_id"
            AND "customers"."email_normalized" LIKE ${`%${escaped.toLowerCase()}%`} ESCAPE '\\'
            ${input.customerScoped ? sql`AND ${input.customerScoped}` : sql``}))`
        : number,
    )
  }
  if (input.cursor) {
    const [at, id] = decode(input.cursor)
    where.push(sql`("placed_at" < ${at} OR ("placed_at" = ${at} AND "id" < ${id}))`)
  }
  const filters = sql.join(where, sql` AND `)
  const scoped = withScope(input.scope ?? allowAllScope(), { table: orders, where: filters })
  return sqlStatement(sql`SELECT "id", "public_id", "number", "state", "payment_status",
      "fulfillment_status", "currency", "total_gross", "has_personalization", "stock_exception",
      "placed_at", "held_at", "payment_due_at"${input.withBuyer ? buyerSql : sql``}
    FROM "orders" WHERE ${scoped.where ?? sql`1 = 1`}
    ORDER BY "placed_at" DESC, "id" DESC LIMIT ${limit + 1}`)
}

export async function listOrders(
  p: Pick<Platform, "batch">,
  input: ListOrdersInput,
): Promise<{ items: OrderSummary[]; nextCursor: string | null }> {
  const limit = Math.min(Math.max(1, Math.trunc(input.limit ?? 50)), ORDER_PAGE_MAX)
  const [rows = []] = await p.batch([listOrdersQuery(input)])
  const page = rows.slice(0, limit)
  const last = page[page.length - 1]
  const tagRows =
    page.length === 0
      ? []
      : ((
          await p.batch([
            sqlStatement(sql`SELECT "order_id", "tag" FROM "order_tags"
              WHERE "order_id" IN (${sql.join(
                page.map((r) => sql`${Number(r.id)}`),
                sql`, `,
              )}) ORDER BY "tag"`),
          ])
        )[0] ?? [])
  const tagsByOrder = new Map<number, string[]>()
  for (const t of tagRows) {
    const id = Number(t.order_id)
    tagsByOrder.set(id, [...(tagsByOrder.get(id) ?? []), String(t.tag)])
  }
  return {
    items: page.map((r) => ({
      publicId: String(r.public_id),
      number: String(r.number),
      state: String(r.state),
      paymentStatus: String(r.payment_status),
      fulfillmentStatus: String(r.fulfillment_status),
      currency: String(r.currency),
      totalGross: Number(r.total_gross),
      hasPersonalization: Number(r.has_personalization) === 1,
      stockException: Number(r.stock_exception) === 1,
      placedAt: Number(r.placed_at),
      ...(input.withBuyer
        ? {
            buyer: r.buyer == null ? null : String(r.buyer),
            onHold: r.held_at != null,
            paymentDueAt: r.payment_due_at == null ? null : Number(r.payment_due_at),
          }
        : {}),
      tags: tagsByOrder.get(Number(r.id)) ?? [],
    })),
    nextCursor:
      rows.length > limit && last ? encode([Number(last.placed_at), Number(last.id)]) : null,
  }
}
