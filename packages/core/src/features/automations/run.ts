import { automationMessages, automations, channels } from "@openmers/db"
import { asc, eq, isNotNull, sql } from "drizzle-orm"
import { type AtomicStatement, type Platform, sqlStatement } from "../../platform"
import { enqueueStatement } from "../outbox"
import { startRuns } from "./starts"
import { HOUR_MS } from "./types"

export const AUTOMATION_SEND_EVENT = "automation.send"
/** Like campaigns: after order mail and shop events. */
export const AUTOMATION_PRIORITY = 2
/** Customers moved on per run; the rest follow in the next one. */
const PAGE = 200
/** Customers written in one transaction. */
const CHUNK = 50
const VIEWS_KEPT_MS = 30 * 24 * HOUR_MS

type P = Pick<Platform, "db" | "atomic" | "batch">
type Message = typeof automationMessages.$inferSelect

/** Runs whose next message is due, with what decides about it. */
const dueSql = (now: number) => sql`SELECT r."id", r."step", r."next_at", a."id" AS automation,
    EXISTS (SELECT 1 FROM "orders" n WHERE n."customer_id" = r."customer_id"
      AND n."channel_id" = a."channel_id" AND n."state" <> 'cancelled' AND n."placed_at" > r."started_at") AS ordered,
    (SELECT count(*) FROM "orders" n WHERE n."customer_id" = r."customer_id"
      AND n."channel_id" = a."channel_id" AND n."state" <> 'cancelled' AND n."placed_at" <= r."started_at") AS orders,
    CASE a."trigger"
      WHEN 'order_placed' THEN EXISTS (SELECT 1 FROM "orders" o WHERE o."public_id" = r."about" AND o."state" = 'cancelled')
      WHEN 'cart_abandoned' THEN NOT EXISTS (SELECT 1 FROM "carts" c JOIN "cart_lines" l ON l."cart_id" = c."id"
        WHERE c."public_id" = r."about" AND c."status" = 'active')
      WHEN 'checkout_abandoned' THEN NOT EXISTS (SELECT 1 FROM "carts" c JOIN "cart_lines" l ON l."cart_id" = c."id"
        WHERE c."public_id" = r."about" AND c."status" = 'active')
      ELSE 0 END AS over,
    a."trigger" IN ('cart_abandoned', 'checkout_abandoned', 'product_viewed') AS until_order
  FROM "automation_runs" r JOIN "automations" a ON a."id" = r."automation_id"
  WHERE r."next_at" <= ${now} AND a."enabled_at" IS NOT NULL
  ORDER BY r."next_at", r."id" LIMIT ${PAGE}`

const applies = (message: Message, orders: number, ordered: boolean) =>
  message.active &&
  (message.orderNumber === null || message.orderNumber === orders) &&
  !(message.unlessOrdered && ordered)

/** Walks one customer past every message that is due; returns what to write. */
function advance(
  p: Pick<Platform, "db">,
  row: Record<string, unknown>,
  messages: readonly Message[],
  now: number,
): { statements: AtomicStatement[]; handed: number } {
  const [id, from] = [Number(row.id), Number(row.step)]
  const ordered = Number(row.ordered) === 1
  const finished = Number(row.over) === 1 || (ordered && Number(row.until_order) === 1)
  const here = sql`EXISTS (SELECT 1 FROM "automation_runs"
    WHERE "id" = ${id} AND "step" = ${from} AND "next_at" IS NOT NULL)`
  const statements: AtomicStatement[] = []
  let step = from
  let nextAt: number | null = finished ? null : Number(row.next_at)
  while (nextAt !== null && nextAt <= now) {
    const message = messages[step]
    const goes = message !== undefined && applies(message, Number(row.orders), ordered)
    if (goes) {
      const payload = { message: message.id, run: id }
      statements.push(
        enqueueStatement(
          p.db,
          { kind: "notify", event: AUTOMATION_SEND_EVENT, payload, priority: AUTOMATION_PRIORITY },
          now,
          here,
        ),
      )
    }
    step += 1
    const next = messages[step]
    // The wait counts from when a message really went out, so a shop that was down sends no pile.
    nextAt = next ? (goes ? now : nextAt) + next.waitHours * HOUR_MS : null
  }
  const handed = statements.length
  // Last: the jobs above are guarded by where the customer stood.
  statements.push(
    sqlStatement(sql`UPDATE "automation_runs" SET "step" = ${step}, "next_at" = ${nextAt}
      WHERE "id" = ${id} AND "step" = ${from}`),
  )
  return { statements, handed }
}

/** Starts and moves on every automation; the messages go to the outbox. Returns how many. */
export async function runAutomations(p: P, now: number): Promise<number> {
  const active = await p.db
    .select({ automation: automations, timezone: channels.timezone })
    .from(automations)
    .innerJoin(channels, eq(channels.id, automations.channelId))
    .where(isNotNull(automations.enabledAt))
  if (active.length === 0) return 0
  const messages = await p.db
    .select()
    .from(automationMessages)
    .orderBy(asc(automationMessages.position))
  const of = (id: number) => messages.filter((message) => message.automationId === id)

  for (const { automation, timezone } of active) {
    const [first, ...others] = of(automation.id)
    if (!first) continue
    const ways = [
      ...new Set([first, ...others].filter((one) => one.active).map((one) => one.channel)),
    ]
    if (ways.length === 0) continue
    const checkoutApart = active.some(
      ({ automation: other }) =>
        other.channelId === automation.channelId && other.trigger === "checkout_abandoned",
    )
    const enabledAt = automation.enabledAt ?? now
    const start = { ...automation, enabledAt, timezone, checkoutApart, ways }
    const firstWait = first.waitHours
    await startRuns(p, { ...start, firstWait }, now)
  }
  const [due = []] = await p.batch([sqlStatement(dueSql(now))])
  let handed = 0
  for (let at = 0; at < due.length; at += CHUNK) {
    const moved = due
      .slice(at, at + CHUNK)
      .map((row) => advance(p, row, of(Number(row.automation)), now))
    await p.atomic(moved.flatMap(({ statements }) => statements))
    handed += moved.reduce((sum, one) => sum + one.handed, 0)
  }
  await p.atomic([
    sqlStatement(
      sql`DELETE FROM "customer_product_views" WHERE "viewed_at" < ${now - VIEWS_KEPT_MS}`,
    ),
  ])
  return handed
}
