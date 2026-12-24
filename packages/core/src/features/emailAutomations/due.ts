import { customers } from "@openmers/db"
import { asc, type SQL, sql } from "drizzle-orm"
import type { Platform } from "../../platform"
import { reachable } from "../emailCampaigns"
import type { AutomationKind } from "./types"

const HOUR_MS = 3_600_000
/**
 * How far back a turn may lie: long enough for a bank transfer that arrives after the order or for a
 * shop that was down, short enough to read few rows every run.
 */
const LOOKBACK_MS = 7 * 24 * HOUR_MS

export type DueAutomation = {
  id: number
  channelId: number
  kind: AutomationKind
  enabledAt: number
  delayHours: number
}

const PAID = sql`o."state" <> 'cancelled' AND o."payment_status" IN ('paid', 'partially_refunded')`

/** Ids of the customers whose step (`from` to `to`) this kind answers. */
function stepSql(kind: AutomationKind, channelId: number, from: number, to: number): SQL {
  if (kind === "welcome") {
    // Their first yes to marketing mail; an imported list gave it somewhere else, earlier.
    return sql`SELECT c."customer_id" FROM "consents" c
      WHERE c."created_at" BETWEEN ${from} AND ${to} AND c."channel" = 'email'
        AND c."purpose" = 'marketing' AND c."status" = 'granted' AND c."source" <> 'import'
        AND NOT EXISTS (SELECT 1 FROM "consents" e WHERE e."customer_id" = c."customer_id"
          AND e."channel" = 'email' AND e."purpose" = 'marketing' AND e."status" = 'granted'
          AND (e."created_at" < c."created_at"
            OR (e."created_at" = c."created_at" AND e."id" < c."id")))`
  }
  const otherOrder = {
    first_order: sql`AND (n."placed_at" < o."placed_at"
      OR (n."placed_at" = o."placed_at" AND n."id" < o."id"))`,
    second_order: sql``,
    win_back: sql`AND n."placed_at" > o."placed_at"`,
  }[kind]
  return sql`SELECT o."customer_id" FROM "orders" o
    WHERE o."channel_id" = ${channelId} AND o."placed_at" BETWEEN ${from} AND ${to} AND ${PAID}
      AND NOT EXISTS (SELECT 1 FROM "orders" n WHERE n."customer_id" = o."customer_id"
        AND n."channel_id" = ${channelId} AND n."id" <> o."id" AND n."state" <> 'cancelled'
        ${otherOrder})`
}

/** Customers whose turn has come since the automation was turned on and who were not handed this mail. */
export async function dueCustomers(
  p: Pick<Platform, "db">,
  automation: DueAutomation,
  now: number,
  limit: number,
) {
  const { channelId, kind } = automation
  const delay = automation.delayHours * HOUR_MS
  const from = Math.max(automation.enabledAt, now - LOOKBACK_MS) - delay
  // (Named in full: a column inside a selected expression loses its table.)
  // A customer may drift away again after a new order; the other mails come once in a lifetime.
  const anchor =
    kind === "win_back"
      ? sql<number>`(SELECT max(a."placed_at") FROM "orders" a WHERE a."customer_id" = "customers"."id"
          AND a."channel_id" = ${channelId} AND a."state" <> 'cancelled')`
      : sql<number>`0`
  return p.db
    .select({ id: customers.id, publicId: customers.publicId, anchor })
    .from(customers)
    .where(
      reachable(
        p,
        channelId,
        sql`${customers.id} IN (${stepSql(kind, channelId, from, now - delay)})
          AND NOT EXISTS (SELECT 1 FROM "email_automation_sends" s
            WHERE s."automation_id" = ${automation.id} AND s."customer_id" = ${customers.id}
              AND s."anchor" = ${anchor})`,
      ),
    )
    .orderBy(asc(customers.id))
    .limit(limit)
}
