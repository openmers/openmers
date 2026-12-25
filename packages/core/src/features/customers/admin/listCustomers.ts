import {
  customerChannels,
  customerGroupMembers,
  customerGroups,
  customers,
  customerTags,
} from "@openmers/db"
import { type SQL, sql } from "drizzle-orm"
import { escapeLike } from "../../../lib/like"
import { type AtomicStatement, type Platform, sqlStatement } from "../../../platform"
import { CustomerError } from "../types"

export type AdminCustomerSummary = {
  publicId: string
  email: string
  firstName: string | null
  lastName: string | null
  phone: string | null
  state: string
  createdAt: number
}

export type AdminCustomerListItem = AdminCustomerSummary & {
  /** Orders of this channel that were not cancelled. */
  orderCount: number
  /** What the paid ones came to, in the channel's currency. */
  paidTotal: number
  lastOrderAt: number | null
}

export const CUSTOMER_SORTS = ["created", "orders", "spent", "lastOrder"] as const
export type CustomerSort = (typeof CUSTOMER_SORTS)[number]

export type ListAdminCustomersInput = {
  /** Newest customers first when left out. A cursor belongs to the sort it was made with. */
  sort?: CustomerSort
  ascending?: boolean
  /** The channel's currency, for `paidTotal`; other currencies are not added up. */
  currency?: string
  channelId: number
  /** Free text over email, first/last name and phone; capped at 100 characters. */
  q?: string
  /** The caller may not read contacts: e-mail and phone match only when typed in full. */
  exactContact?: boolean
  state?: string
  /** Exact tag match through `customer_tags_tag_idx`; normalized to trim + lowercase. */
  tag?: string
  cursor?: string
  limit?: number
  /** Extra condition on `customers` (the admin's record policy); omitted means none. */
  scoped?: SQL
  /** Only customers that are members of this manual group. */
  groupPublicId?: string
}

export const ADMIN_CUSTOMER_PAGE_MAX = 100

type Cursor = [createdAt: number, id: number]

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
  throw new CustomerError("INVALID_INPUT", "invalid cursor")
}

/** Subqueries over a customer's orders in the channel; 0 where there are none. */
function orderFigures({ channelId, currency }: ListAdminCustomersInput) {
  const of = sql`FROM "orders" o WHERE o."customer_id" = ${customers.id}
    AND o."channel_id" = ${channelId} AND o."state" <> 'cancelled'`
  return {
    count: sql`(SELECT count(*) ${of})`,
    spent: sql`(SELECT coalesce(sum(o."total_gross"), 0) ${of}
      AND o."payment_status" IN ('paid', 'partially_refunded') AND o."currency" = ${currency ?? ""})`,
    lastOrder: sql`(SELECT coalesce(max(o."placed_at"), 0) ${of})`,
  }
}

/**
 * Customers visible through the active channel (`customer_channels.channel_id`), newest first on
 * `(created_at, id)` unless sorted by their orders. The search adds `LIKE` terms over email, names and phone; the term itself
 * is a bound parameter and wildcards are escaped, so no input reaches the SQL text.
 */
export function listAdminCustomersQuery(input: ListAdminCustomersInput): AtomicStatement {
  const limit = Math.min(Math.max(1, Math.trunc(input.limit ?? 50)), ADMIN_CUSTOMER_PAGE_MAX)
  const where = [
    sql`EXISTS (SELECT 1 FROM ${customerChannels}
      WHERE ${customerChannels.customerId} = ${customers.id}
        AND ${customerChannels.channelId} = ${input.channelId})`,
  ]
  if (input.scoped) where.push(input.scoped)
  if (input.groupPublicId) {
    where.push(sql`EXISTS (SELECT 1 FROM ${customerGroupMembers}
      JOIN ${customerGroups} ON ${customerGroups.id} = ${customerGroupMembers.groupId}
      WHERE ${customerGroupMembers.customerId} = ${customers.id}
        AND ${customerGroups.publicId} = ${input.groupPublicId})`)
  }
  if (input.state) where.push(sql`${customers.state} = ${input.state}`)
  const tag = input.tag?.trim().toLowerCase()
  if (tag) {
    where.push(sql`EXISTS (SELECT 1 FROM ${customerTags}
      WHERE ${customerTags.customerId} = ${customers.id} AND ${customerTags.tag} = ${tag})`)
  }
  const term = input.q?.trim().slice(0, 100)
  if (term) {
    const pattern = `%${escapeLike(term)}%`
    const contact = input.exactContact
      ? sql`${customers.emailNormalized} = ${term.toLowerCase()}
          OR ${customers.phone} = ${term.replace(/[\s()-]/g, "")}`
      : sql`${customers.emailNormalized} LIKE ${pattern} ESCAPE '\\'
          OR COALESCE(${customers.phone}, '') LIKE ${pattern} ESCAPE '\\'`
    where.push(sql`(${contact}
      OR COALESCE(${customers.firstName}, '') LIKE ${pattern} ESCAPE '\\'
      OR COALESCE(${customers.lastName}, '') LIKE ${pattern} ESCAPE '\\')`)
  }
  const { count, spent, lastOrder } = orderFigures(input)
  // shortcut: these sorts read the orders of every customer, keep figures per customer past ~100k
  const key = { created: sql`${customers.createdAt}`, orders: count, spent, lastOrder }[
    input.sort ?? "created"
  ]
  const [past, way] = input.ascending ? [sql`>`, sql`ASC`] : [sql`<`, sql`DESC`]
  if (input.cursor) {
    const [at, id] = decode(input.cursor)
    where.push(sql`(${key} ${past} ${at} OR (${key} = ${at} AND ${customers.id} ${past} ${id}))`)
  }
  const filters = sql.join(where, sql` AND `)
  return sqlStatement(sql`SELECT ${customers.id}, ${customers.publicId}, ${customers.email},
      ${customers.firstName}, ${customers.lastName}, ${customers.phone}, ${customers.state},
      ${customers.createdAt}, ${count} AS "order_count", ${spent} AS "paid_total",
      ${lastOrder} AS "last_order_at", ${key} AS "sort_key"
    FROM ${customers} WHERE ${filters}
    ORDER BY ${key} ${way}, ${customers.id} ${way} LIMIT ${limit + 1}`)
}

export async function listAdminCustomers(
  p: Pick<Platform, "batch">,
  input: ListAdminCustomersInput,
): Promise<{ items: AdminCustomerListItem[]; nextCursor: string | null }> {
  const limit = Math.min(Math.max(1, Math.trunc(input.limit ?? 50)), ADMIN_CUSTOMER_PAGE_MAX)
  const [rows = []] = await p.batch([listAdminCustomersQuery(input)])
  const page = rows.slice(0, limit)
  const last = page[page.length - 1]
  return {
    items: page.map((r) => ({
      publicId: String(r.public_id),
      email: String(r.email),
      firstName: r.first_name === null ? null : String(r.first_name),
      lastName: r.last_name === null ? null : String(r.last_name),
      phone: r.phone === null ? null : String(r.phone),
      state: String(r.state),
      createdAt: Number(r.created_at),
      orderCount: Number(r.order_count),
      paidTotal: Number(r.paid_total),
      lastOrderAt: Number(r.last_order_at) || null,
    })),
    nextCursor:
      rows.length > limit && last ? encode([Number(last.sort_key), Number(last.id)]) : null,
  }
}
