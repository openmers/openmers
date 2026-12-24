import { sql } from "drizzle-orm"
import { type Platform, sqlStatement } from "../../../platform"
import { enqueueStatement } from "../../outbox"

export const PAYMENT_DUE_EVENT = "order.payment_due"

/** The first reminder goes out this long before the due date. */
const AHEAD_MS = 3 * 86_400_000
const LIMIT = 100

/** One reminder shortly before an order has to be paid and one when it is overdue. */
export async function remindDuePayments(
  p: Pick<Platform, "db" | "atomic" | "batch">,
  now: number,
): Promise<number> {
  const stage = sql`CASE WHEN "payment_due_at" < ${now} THEN 2 ELSE 1 END`
  const open = sql`"payment_status" = 'awaiting' AND "state" <> 'cancelled'`
  const [rows = []] = await p.batch([
    sqlStatement(sql`SELECT "id", "public_id", ${stage} AS "stage" FROM "orders"
      WHERE ${open} AND "payment_due_at" < ${now + AHEAD_MS} AND "payment_reminders" < ${stage}
      ORDER BY "payment_due_at" LIMIT ${LIMIT}`),
  ])
  if (rows.length === 0) return 0
  await p.atomic(
    rows.flatMap((row) => {
      const reminder = Number(row.stage)
      const waiting = sql`"id" = ${Number(row.id)} AND ${open} AND "payment_reminders" < ${reminder}`
      const order = String(row.public_id)
      return [
        // the event first: its guard reads the order before the mark
        enqueueStatement(
          p.db,
          {
            kind: "event",
            event: PAYMENT_DUE_EVENT,
            payload: { order },
            dedupeKey: `payment_due:${order}:${reminder}`,
          },
          now,
          sql`EXISTS (SELECT 1 FROM "orders" WHERE ${waiting})`,
        ),
        sqlStatement(sql`UPDATE "orders" SET "payment_reminders" = ${reminder} WHERE ${waiting}`),
      ]
    }),
  )
  return rows.length
}
