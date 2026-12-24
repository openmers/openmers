import { sql } from "drizzle-orm"
import { type Platform, sqlStatement } from "../../platform"
import { DraftOrderError, draftOrderNumber } from "./types"

type P = Pick<Platform, "batch">

export type DraftOrderStatus = "open" | "sent" | "paying" | "ordered"

/** Cart `k` of the draft `d` and the order `o` made from it, when there is one. */
const FROM = sql`"draft_orders" d JOIN "carts" k ON k."id" = d."cart_id"
  LEFT JOIN "customers" c ON c."id" = k."customer_id"
  LEFT JOIN "orders" o ON o."id" = (SELECT x."id" FROM "orders" x
    JOIN "checkout_reservations" r ON r."id" = x."reservation_id" WHERE r."cart_id" = k."id" LIMIT 1)
  LEFT JOIN "returns" b ON b."id" = d."return_id"
  LEFT JOIN "orders" e ON e."id" = b."order_id"`

const COLUMNS = sql`d."public_id", d."seq", d."note", d."sent_at", d."created_at", d."updated_at",
  k."public_id" AS cart, k."version", k."status", k."email", k."currency",
  c."public_id" AS customer_id, c."email" AS customer_email, c."first_name", c."last_name",
  o."public_id" AS order_id, o."number" AS order_number,
  e."public_id" AS exchange_id, e."number" AS exchange_number,
  EXISTS (SELECT 1 FROM "checkout_reservations" r WHERE r."cart_id" = k."id"
    AND r."status" IN ('active', 'payment_pending')) AS paying,
  (SELECT coalesce(sum(l."quantity"), 0) FROM "cart_lines" l WHERE l."cart_id" = k."id") AS units`

const text = (value: unknown) => (value == null ? null : String(value))

function toDraft(row: Record<string, unknown>) {
  const name = [row.first_name, row.last_name].filter(Boolean).join(" ")
  const status: DraftOrderStatus = row.order_id
    ? "ordered"
    : Number(row.paying) === 1
      ? "paying"
      : row.sent_at == null
        ? "open"
        : "sent"
  return {
    id: String(row.public_id),
    number: draftOrderNumber(Number(row.seq)),
    status,
    cart: String(row.cart),
    version: Number(row.version),
    currency: String(row.currency),
    note: text(row.note),
    customer: row.customer_id
      ? { id: String(row.customer_id), name: name || String(row.customer_email) }
      : null,
    email: text(row.email),
    order: row.order_id ? { id: String(row.order_id), number: String(row.order_number) } : null,
    /** The order whose return this draft replaces. */
    exchangeOf: row.exchange_id
      ? { id: String(row.exchange_id), number: String(row.exchange_number) }
      : null,
    units: Number(row.units),
    sentAt: row.sent_at == null ? null : Number(row.sent_at),
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at),
  }
}

export type DraftOrderSummary = ReturnType<typeof toDraft>

/** Drafts of the channel, newest first. */
export async function listDraftOrders(
  p: P,
  input: { channelId: number; cursor?: string; limit?: number },
) {
  const limit = Math.min(Math.max(1, input.limit ?? 50), 100)
  if (input.cursor && !/^\d{1,16}$/.test(input.cursor)) {
    throw new DraftOrderError("INVALID_INPUT", "invalid cursor")
  }
  const after = input.cursor ? sql`AND d."seq" < ${Number(input.cursor)}` : sql``
  const [rows = []] = await p.batch([
    sqlStatement(sql`SELECT ${COLUMNS} FROM ${FROM}
      WHERE d."channel_id" = ${input.channelId} ${after} ORDER BY d."seq" DESC LIMIT ${limit + 1}`),
  ])
  const page = rows.slice(0, limit)
  return {
    items: page.map(toDraft),
    nextCursor: rows.length > limit ? String(page.at(-1)?.seq) : null,
  }
}

export async function getDraftOrder(p: P, input: { channelId: number; id: string }) {
  const [rows = []] = await p.batch([
    sqlStatement(sql`SELECT ${COLUMNS} FROM ${FROM}
      WHERE d."public_id" = ${input.id} AND d."channel_id" = ${input.channelId}`),
  ])
  if (!rows[0]) throw new DraftOrderError("NOT_FOUND", "draft order not found")
  return toDraft(rows[0])
}
