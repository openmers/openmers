import { type SQL, sql } from "drizzle-orm"
import { affected, type Platform, sqlStatement } from "../../../platform"
import { type AuditActor, auditStatement } from "../../audit"
import { enqueueStatement } from "../../outbox"
import { CartError } from "../types"
import { abandonedCartSql, HOUR_MS, notJustRemindedSql, remindableOwnerSql } from "./abandoned"
import { CART_REMINDER_EVENT } from "./remindAbandonedCarts"
import { resolveCartReminderSettings } from "./settings"

/**
 * One reminder sent by staff for a cart of the abandoned list, whether or not automatic reminders are
 * on. The consent rules stay the same, and a cart is not reminded twice within a day. The mark also
 * keeps the automatic reminder away from this cart.
 */
export async function remindCart(
  ctx: {
    platform: Pick<Platform, "db" | "atomic" | "batch">
    channelId: number
    now: number
    requestId: string
  },
  input: {
    cartPublicId: string
    actor: AuditActor
    /** Condition on `customers` (the admin's record policy). */
    scoped?: SQL
  },
): Promise<void> {
  const { platform, channelId, now } = ctx
  const { delayHours } = await resolveCartReminderSettings(platform.db, channelId)
  const listed = sql`FROM "carts" c JOIN "customers" cu ON cu."id" = c."customer_id"
    WHERE c."public_id" = ${input.cartPublicId}
      AND ${abandonedCartSql(channelId, now, delayHours * HOUR_MS)}${
        input.scoped
          ? sql` AND cu."id" IN (SELECT "customers"."id" FROM "customers" WHERE ${input.scoped})`
          : sql``
      }`
  const won = sql`EXISTS (SELECT 1 ${listed} AND ${remindableOwnerSql()} AND ${notJustRemindedSql(now)})`
  const result = await platform.atomic([
    enqueueStatement(
      platform.db,
      {
        kind: "event",
        event: CART_REMINDER_EVENT,
        payload: { cart: input.cartPublicId, channel: channelId },
        dedupeKey: `cart_reminder:${input.cartPublicId}:${now}`,
      },
      now,
      won,
    ),
    auditStatement(
      platform.db,
      {
        actor: input.actor,
        action: "customers:write",
        entityType: "cart",
        entityPublicId: input.cartPublicId,
        channelId,
        after: { reminded: true },
        requestId: ctx.requestId,
      },
      now,
      won,
    ),
    sqlStatement(sql`UPDATE "carts" SET "reminded_at" = ${now}
      WHERE "public_id" = ${input.cartPublicId} AND ${won}`),
  ])
  if (affected(result, 2)) return
  const [rows = []] = await platform.batch([sqlStatement(sql`SELECT 1 ${listed}`)])
  if (!rows[0]) throw new CartError("NOT_FOUND", "this cart is not waiting for its customer")
  throw new CartError(
    "CART_CHANGED",
    "The customer was reminded in the last day, or did not allow marketing e-mail.",
  )
}
