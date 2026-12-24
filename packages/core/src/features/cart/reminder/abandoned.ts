import { type SQL, sql } from "drizzle-orm"
import { type Platform, sqlStatement } from "../../../platform"
import { CartError } from "../types"
import { resolveCartReminderSettings } from "./settings"

export const HOUR_MS = 3_600_000
export const ABANDONED_PAGE_DEFAULT = 50
export const ABANDONED_PAGE_MAX = 100

/**
 * An abandoned cart (alias `c`): `active`, not expired, idle for `delayMs` (every line write bumps
 * `updated_at`), at least one line, and no blocking checkout reservation (active, payment_pending
 * or settled). Failed, expired and released reservations do not block a reminder.
 * Shared by the reminder job and the admin list so both mean the same carts.
 */
// Local copy of checkout's open-reservation statuses (checkout/types); cart must not import
// checkout, which depends on cart. Keep in sync with OPEN_RESERVATION_STATUSES there.
export const BLOCKING_RESERVATION_STATUSES = ["active", "payment_pending", "settled"] as const

export function blockingReservationsSql(): SQL {
  const statuses = sql.join(
    BLOCKING_RESERVATION_STATUSES.map((s) => sql`${s}`),
    sql`, `,
  )
  return sql`EXISTS (SELECT 1 FROM "checkout_reservations" r WHERE r."cart_id" = c."id" AND r."status" IN (${statuses}))`
}

export function abandonedCartSql(channelId: number, now: number, delayMs: number): SQL {
  return sql`c."channel_id" = ${channelId} AND c."status" = 'active' AND c."draft" IS NULL
      AND c."expires_at" > ${now} AND c."updated_at" <= ${now - delayMs}
      AND EXISTS (SELECT 1 FROM "cart_lines" l WHERE l."cart_id" = c."id")
      AND NOT ${blockingReservationsSql()}`
}

/**
 * The owner (alias `cu`) may be reminded: a signed-in, active customer with a deliverable e-mail who
 * allowed marketing e-mail.
 */
export function remindableOwnerSql(): SQL {
  return sql`(cu."user_id" IS NOT NULL AND cu."state" = 'active' AND trim(cu."email") <> ''
    AND cu."email_bounced_at" IS NULL AND cu."deletion_requested_at" IS NULL
    AND EXISTS (SELECT 1 FROM "customer_consent_state" s WHERE s."customer_id" = cu."id"
      AND s."channel" = 'email' AND s."purpose" = 'marketing' AND s."status" = 'granted'))`
}

/** Staff may remind again after this long. */
export const REMIND_AGAIN_MS = 24 * HOUR_MS

/** The owner was not reminded of this cart (alias `c`) in the last day. */
export function notJustRemindedSql(now: number): SQL {
  return sql`(c."reminded_at" IS NULL OR c."reminded_at" <= ${now - REMIND_AGAIN_MS})`
}

export type AbandonedCartRow = {
  cartId: string
  /** The owner (null for a guest cart); lets the caller price the cart with the owner's groups. */
  customer: { id: number; publicId: string } | null
  email: string | null
  itemCount: number
  currency: string
  updatedAt: number
  reminderSentAt: number | null
  /** Whether `remindCart` would write to the owner now. */
  canRemind: boolean
}

const CURSOR_SHAPE = /^(\d{1,16}):(\d{1,16})$/

/**
 * Admin read: the channel's abandoned carts (idle threshold = the reminder delay setting, whether or
 * not reminders are on), most recently touched first. Keyset on `(updated_at, id)`; the cursor is
 * `updatedAt:id`. E-mail: the cart's own (guest checkout) or else the owner's.
 */
export async function listAbandonedCarts(
  p: Pick<Platform, "db" | "batch">,
  input: {
    channelId: number
    now: number
    cursor?: string
    limit?: number
    /** Condition on `customers` (the admin's record policy): carts of other owners are left out. */
    scoped?: SQL
  },
): Promise<{ items: AbandonedCartRow[]; nextCursor: string | null }> {
  const limit = Math.min(Math.max(1, input.limit ?? ABANDONED_PAGE_DEFAULT), ABANDONED_PAGE_MAX)
  let after = sql``
  if (input.cursor) {
    const match = CURSOR_SHAPE.exec(input.cursor)
    if (!match) throw new CartError("INVALID_INPUT", "invalid cursor")
    const [updatedAt, id] = [Number(match[1]), Number(match[2])]
    after = sql` AND (c."updated_at" < ${updatedAt} OR (c."updated_at" = ${updatedAt} AND c."id" < ${id}))`
  }
  const owner = input.scoped
    ? sql` AND (c."customer_id" IS NULL OR c."customer_id" IN (SELECT "customers"."id" FROM "customers" WHERE ${input.scoped}))`
    : sql``
  const { delayHours } = await resolveCartReminderSettings(p.db, input.channelId)
  const [rows = []] = await p.batch([
    sqlStatement(sql`SELECT c."id", c."public_id", cu."id" AS customer_id, cu."public_id" AS customer_public_id, c."currency", c."updated_at", c."reminded_at",
        coalesce(nullif(trim(c."email"), ''), cu."email") AS email,
        (SELECT sum(l."quantity") FROM "cart_lines" l WHERE l."cart_id" = c."id") AS item_count,
        cu."id" IS NOT NULL AND ${remindableOwnerSql()} AND ${notJustRemindedSql(input.now)} AS can_remind
      FROM "carts" c LEFT JOIN "customers" cu ON cu."id" = c."customer_id"
      WHERE ${abandonedCartSql(input.channelId, input.now, delayHours * HOUR_MS)}${after}${owner}
      ORDER BY c."updated_at" DESC, c."id" DESC LIMIT ${limit + 1}`),
  ])
  const page = rows.slice(0, limit)
  const last = page.at(-1)
  return {
    items: page.map((r) => ({
      cartId: String(r.public_id),
      customer:
        r.customer_id == null
          ? null
          : { id: Number(r.customer_id), publicId: String(r.customer_public_id) },
      email: r.email == null ? null : String(r.email),
      itemCount: Number(r.item_count ?? 0),
      currency: String(r.currency),
      updatedAt: Number(r.updated_at),
      reminderSentAt: r.reminded_at == null ? null : Number(r.reminded_at),
      canRemind: Number(r.can_remind) === 1,
    })),
    nextCursor:
      rows.length > limit && last ? `${Number(last.updated_at)}:${Number(last.id)}` : null,
  }
}
