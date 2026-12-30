import { customers } from "@openmers/db"
import { type SQL, sql } from "drizzle-orm"
import { channelDay } from "../../lib/channelDay"
import { type Platform, sqlStatement } from "../../platform"
import { abandonedCartSql } from "../cart"
import { BIRTH_DATE_FIELD } from "../customers"
import { groupCondition, reachable } from "../emailCampaigns"
import type { MessageChannel } from "../messages"
import { type AutomationTrigger, HOUR_MS } from "./types"

/** Starts per automation and run; the rest follow in the next run. */
const PAGE = 500
/**
 * How far back a turn may lie: long enough for a bank transfer that arrives after the order or for a
 * shop that was down, short enough to read few rows every run.
 */
const LOOKBACK_MS = 7 * 24 * HOUR_MS
/** Nobody hears about the products they looked at more often than this. */
const VIEW_PAUSE_MS = 7 * 24 * HOUR_MS

export type ActiveAutomation = {
  id: number
  channelId: number
  trigger: AutomationTrigger
  groupId: number | null
  enabledAt: number
  timezone: string
  /** Wait of the first message. */
  firstWait: number
  /** Another automation of the shop writes to those who reached the checkout. */
  checkoutApart: boolean
  /** What its messages are sent with; whoever none of them reaches is not started. */
  ways: MessageChannel[]
}

const PAID = sql`o."state" <> 'cancelled' AND o."payment_status" IN ('paid', 'partially_refunded')`
/** A cart that got as far as an address, an e-mail or a way of delivery. */
const AT_CHECKOUT = sql`(c."shipping_address" IS NOT NULL OR c."shipping_method_id" IS NOT NULL OR c."email" IS NOT NULL)`

/** `customer_id, anchor, about, at` of everybody whose first message is due now. */
async function startsSql(p: Pick<Platform, "db">, a: ActiveAutomation, now: number): Promise<SQL> {
  const { channelId, trigger } = a
  const wait = a.firstWait * HOUR_MS
  const to = now - wait
  const from = Math.max(a.enabledAt, now - LOOKBACK_MS) - wait
  if (trigger === "subscribed") {
    // Their first yes to marketing; an imported list gave it somewhere else, earlier.
    const mail = sql`SELECT c."customer_id", 0 AS anchor, NULL AS about, c."created_at" AS at FROM "consents" c
      WHERE c."created_at" BETWEEN ${from} AND ${to} AND c."channel" = 'email'
        AND c."purpose" = 'marketing' AND c."status" = 'granted' AND c."source" <> 'import'
        AND NOT EXISTS (SELECT 1 FROM "consents" e WHERE e."customer_id" = c."customer_id"
          AND e."channel" = 'email' AND e."purpose" = 'marketing' AND e."status" = 'granted'
          AND (e."created_at" < c."created_at"
            OR (e."created_at" = c."created_at" AND e."id" < c."id")))`
    const chat = sql`SELECT w."customer_id", 0 AS anchor, NULL AS about, w."created_at" AS at
      FROM "whatsapp_consents" w WHERE w."created_at" BETWEEN ${from} AND ${to} AND w."granted" = 1
        AND NOT EXISTS (SELECT 1 FROM "whatsapp_consents" e WHERE e."customer_id" = w."customer_id"
          AND e."granted" = 1 AND e."id" < w."id")`
    const bot = sql`SELECT t."customer_id", 0 AS anchor, NULL AS about, t."created_at" AS at
      FROM "telegram_consents" t JOIN "telegram_bots" b ON b."bot_id" = t."bot_id"
      WHERE b."channel_id" = ${channelId} AND t."created_at" BETWEEN ${from} AND ${to} AND t."granted" = 1
        AND NOT EXISTS (SELECT 1 FROM "telegram_consents" e WHERE e."customer_id" = t."customer_id"
          AND e."bot_id" = t."bot_id" AND e."granted" = 1 AND e."id" < t."id")`
    const yes = { email: mail, whatsapp: chat, telegram: bot }
    return sql.join(
      a.ways.map((way) => yes[way]),
      sql` UNION ALL `,
    )
  }
  if (trigger === "order_placed") {
    return sql`SELECT o."customer_id", o."placed_at" AS anchor, o."public_id" AS about, o."placed_at" AS at
      FROM "orders" o WHERE o."channel_id" = ${channelId} AND o."placed_at" BETWEEN ${from} AND ${to} AND ${PAID}`
  }
  if (trigger === "cart_abandoned" || trigger === "checkout_abandoned") {
    const stage =
      trigger === "checkout_abandoned"
        ? sql` AND ${AT_CHECKOUT}`
        : a.checkoutApart
          ? sql` AND NOT ${AT_CHECKOUT}`
          : sql``
    return sql`SELECT c."customer_id", c."id" AS anchor, c."public_id" AS about, c."updated_at" AS at
      FROM "carts" c WHERE ${abandonedCartSql(channelId, now, wait)} AND c."updated_at" >= ${from}
        AND c."customer_id" IS NOT NULL AND c."reminded_at" IS NULL${stage}`
  }
  if (trigger === "product_viewed") {
    // Whoever put something in the cart or ordered since is no longer only looking.
    return sql`SELECT v."customer_id", v."viewed_at" AS anchor, p."public_id" AS about, v."viewed_at" AS at
      FROM "customer_product_views" v JOIN "products" p ON p."id" = v."product_id"
      WHERE v."channel_id" = ${channelId} AND v."viewed_at" BETWEEN ${from} AND ${to}
        AND NOT EXISTS (SELECT 1 FROM "carts" c JOIN "cart_lines" l ON l."cart_id" = c."id"
          WHERE c."customer_id" = v."customer_id" AND c."status" = 'active')
        AND NOT EXISTS (SELECT 1 FROM "orders" o WHERE o."customer_id" = v."customer_id"
          AND o."placed_at" >= v."viewed_at")
        AND NOT EXISTS (SELECT 1 FROM "automation_runs" r WHERE r."automation_id" = ${a.id}
          AND r."customer_id" = v."customer_id" AND r."started_at" > ${now - VIEW_PAUSE_MS})`
  }
  if (trigger === "group_joined") {
    const members = await groupCondition(p, { channelId, groupId: a.groupId ?? 0, now })
    return sql`SELECT "customers"."id" AS customer_id, 0 AS anchor, NULL AS about, ${now} AS at
      FROM "customers" WHERE ${members}`
  }
  const today = channelDay(now, a.timezone)
  return sql`SELECT "customers"."id" AS customer_id, ${Number(today.slice(0, 4))} AS anchor, NULL AS about, ${now} AS at
    FROM "customers" WHERE substr(json_extract("customers"."custom_fields", ${`$.${BIRTH_DATE_FIELD}`}), 6, 5) = ${today.slice(5)}`
}

/** Puts everybody whose turn has come on their way; a start is never taken twice. */
export async function startRuns(
  p: Pick<Platform, "db" | "atomic">,
  automation: ActiveAutomation,
  now: number,
): Promise<number> {
  const starts = await startsSql(p, automation, now)
  const { id, channelId, firstWait, trigger } = automation
  const cart = trigger === "cart_abandoned" || trigger === "checkout_abandoned"
  const changes = await p.atomic([
    sqlStatement(sql`INSERT INTO "automation_runs"
      ("automation_id", "customer_id", "anchor", "about", "started_at", "next_at")
      SELECT ${id}, x."customer_id", x."anchor", x."about", x."at", x."at" + ${firstWait * HOUR_MS}
      FROM (${starts}) x
      WHERE x."customer_id" IN (SELECT ${customers.id} FROM ${customers} WHERE ${reachable(p, channelId, undefined, automation.ways)})
        AND NOT EXISTS (SELECT 1 FROM "automation_runs" r WHERE r."automation_id" = ${id}
          AND r."customer_id" = x."customer_id" AND r."anchor" = x."anchor")
      LIMIT ${PAGE} ON CONFLICT DO NOTHING`),
    // The list of abandoned carts shows it, and nobody reminds of the same cart by hand right after.
    ...(cart
      ? [
          sqlStatement(sql`UPDATE "carts" SET "reminded_at" = ${now} WHERE "public_id" IN
            (SELECT "about" FROM "automation_runs" WHERE "automation_id" = ${id} AND "step" = 0
              AND "next_at" IS NOT NULL)`),
        ]
      : []),
  ])
  return changes[0] ?? 0
}

/** Members a group already has when the automation is turned on: they did not join it now. */
export async function passOverMembers(
  p: Pick<Platform, "db">,
  automation: { id: number; channelId: number; groupId: number | null },
  now: number,
) {
  const { id, channelId } = automation
  const members = await groupCondition(p, { channelId, groupId: automation.groupId ?? 0, now })
  return sqlStatement(sql`INSERT INTO "automation_runs"
    ("automation_id", "customer_id", "anchor", "started_at")
    SELECT ${id}, "customers"."id", 0, ${now} FROM "customers" WHERE ${members}
    ON CONFLICT DO NOTHING`)
}
