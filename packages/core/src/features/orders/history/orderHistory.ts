import { type SQL, sql } from "drizzle-orm"
import { type Platform, sqlStatement } from "../../../platform"
import { jsonRecord } from "../queries/jsonRecord"
import { fromAudit, fromEvent, type HistoryRow } from "./entries"

export type OrderHistoryEntry = {
  id: string
  at: number
  /** What happened, e.g. `placed`, `held`, `shipment_shipped`, `payment_received`. */
  kind: string
  /** Who did it; `null` when the shop did it by itself. */
  by: { type: "admin" | "customer" | "app" | "apiKey" | "agent"; name: string | null } | null
  amount: number | null
  /** Reason, note, tag or tracking number. */
  text: string | null
  /** A mail, SMS or Telegram message to the customer; the address is masked. */
  message?: { id: string; type: string; channel: "email" | "sms" | "telegram"; recipient: string }
}

/** Entries of one order that are read at most, per source. */
const LIMIT = 200

const nameOf = (type: SQL, id: SQL) => sql`CASE ${type}
  WHEN 'admin' THEN (SELECT "name" FROM "admin_users" WHERE "id" = ${id})
  WHEN 'app' THEN (SELECT "name" FROM "app_installations" WHERE "id" = ${id})
  WHEN 'apiKey' THEN (SELECT "name" FROM "api_keys" WHERE "id" = ${id}) END`

const ACTORS = ["admin", "customer", "app", "apiKey", "agent"] as const

function byOf(row: HistoryRow): OrderHistoryEntry["by"] {
  const type = ACTORS.find((known) => known === row.actor_type)
  return type ? { type, name: row.actor_name == null ? null : String(row.actor_name) } : null
}

/**
 * Everything that happened to an order, newest first: its events, the audit rows of the order and of
 * its shipments, payments and returns, its notes, payments and refunds, and the messages to its customer. The caller has checked that
 * the admin may read the order.
 */
export async function orderHistory(
  p: Pick<Platform, "batch">,
  orderPublicId: string,
): Promise<OrderHistoryEntry[]> {
  const order = sql`(SELECT "id" FROM "orders" WHERE "public_id" = ${orderPublicId})`
  const actorType = sql`json_extract(e."actor", '$.type')`
  const audited = (types: SQL, ids: SQL) => sql`SELECT a."seq", a."created_at", a."action",
      a."entity_type", a."entity_public_id", a."after", a."actor_type",
      ${nameOf(sql`a."actor_type"`, sql`a."actor_id"`)} AS "actor_name"
    FROM "audit_log" a WHERE a."entity_type" IN (${types}) AND a."entity_public_id" IN (${ids})`
  const [
    events = [],
    audits = [],
    notes = [],
    payments = [],
    refunds = [],
    parcels = [],
    messages = [],
  ] = await p.batch([
    sqlStatement(sql`SELECT e."id", e."created_at", e."kind", e."to_state", e."data",
          ${actorType} AS "actor_type",
          ${nameOf(actorType, sql`json_extract(e."actor", '$.id')`)} AS "actor_name"
        FROM "order_events" e WHERE e."order_id" = ${order} ORDER BY e."id" DESC LIMIT ${LIMIT}`),
    sqlStatement(sql`SELECT * FROM (
          ${audited(sql`'order', 'order_tag'`, sql`${orderPublicId}`)}
          UNION ALL ${audited(
            sql`'fulfillment'`,
            sql`SELECT "public_id" FROM "fulfillments" WHERE "order_id" = ${order}`,
          )}
          UNION ALL ${audited(
            sql`'payment'`,
            sql`SELECT "public_id" FROM "payments" WHERE "order_id" = ${order}`,
          )}
          UNION ALL ${audited(
            sql`'return'`,
            sql`SELECT "public_id" FROM "returns" WHERE "order_id" = ${order}`,
          )}
        ) ORDER BY "seq" DESC LIMIT ${LIMIT}`),
    sqlStatement(sql`SELECT "id", "created_at", "body", "visibility", "author_name"
        FROM "order_notes" WHERE "order_id" = ${order} AND "deleted_at" IS NULL
        ORDER BY "id" DESC LIMIT ${LIMIT}`),
    sqlStatement(sql`SELECT p."public_id", p."created_at", p."amount", p."state", m."name"
        FROM "payments" p JOIN "payment_methods" m ON m."id" = p."payment_method_id"
        WHERE p."order_id" = ${order} ORDER BY p."id" DESC LIMIT ${LIMIT}`),
    sqlStatement(sql`SELECT "public_id", "created_at", "amount", "state", "reason"
        FROM "refunds" WHERE "order_id" = ${order} ORDER BY "id" DESC LIMIT ${LIMIT}`),
    sqlStatement(sql`SELECT "public_id", "carrier", "tracking_number" FROM "fulfillments"
        WHERE "order_id" = ${order}`),
    sqlStatement(sql`SELECT "outbox_public_id", "created_at", "type", "channel", "recipient",
          "status" FROM "notification_log" WHERE "order_public_id" = ${orderPublicId}
        UNION ALL SELECT "outbox_public_id", "created_at", "type", 'telegram', '',
          CASE "status" WHEN 'blocked' THEN 'failed' ELSE "status" END
        FROM "telegram_sends" WHERE "order_public_id" = ${orderPublicId}
        ORDER BY "created_at" DESC LIMIT ${LIMIT}`),
  ])

  const entry = (
    id: string,
    row: HistoryRow,
    kind: string,
    rest: Partial<OrderHistoryEntry> = {},
  ): OrderHistoryEntry => ({
    id,
    at: Number(row.created_at),
    kind,
    by: byOf(row),
    amount: null,
    text: null,
    ...rest,
  })
  const text = (value: unknown) => (typeof value === "string" && value !== "" ? value : null)
  const tracking = new Map(
    parcels.map((row) => [
      String(row.public_id),
      [row.carrier, row.tracking_number].filter(Boolean).join(" ") || null,
    ]),
  )
  // who recorded a payment or started a refund is only in the audit log
  const doneBy = new Map<string, OrderHistoryEntry["by"]>()
  const captured = new Set<string>()
  for (const row of audits) {
    const after = jsonRecord(row.after)
    if (row.action === "payments:mark_paid") doneBy.set(String(row.entity_public_id), byOf(row))
    if (row.action === "payments:capture") captured.add(String(row.entity_public_id))
    if (row.action === "payments:refund" && text(after?.refund)) {
      doneBy.set(String(after?.refund), byOf(row))
    }
  }

  const all = [
    ...events.flatMap((row) => {
      const found = fromEvent(row)
      return found ? [entry(`event-${row.id}`, row, found.kind, { text: found.text ?? null })] : []
    }),
    ...audits.flatMap((row) => {
      const found = fromAudit(row)
      if (!found) return []
      const { kind, amount = null } = found
      const own = kind.startsWith("shipment_") ? tracking.get(String(row.entity_public_id)) : null
      const item = entry(`audit-${row.seq}`, row, kind, { amount, text: found.text ?? own ?? null })
      // a return nobody of the shop asked for came from the customer
      const buyer = kind === "return_requested" && item.by === null
      return [buyer ? { ...item, by: { type: "customer" as const, name: null } } : item]
    }),
    ...notes.map((row) =>
      entry(`note-${row.id}`, row, "note", {
        by:
          row.visibility === "customer"
            ? { type: "customer", name: null }
            : { type: "admin", name: text(row.author_name) },
        text: String(row.body),
      }),
    ),
    ...payments.map((row) => {
      const id = String(row.public_id)
      const held = row.state === "authorized" || row.state === "cancelled" || captured.has(id)
      return entry(
        `payment-${id}`,
        row,
        row.state === "declined"
          ? "payment_declined"
          : held
            ? "payment_authorized"
            : "payment_received",
        { amount: Number(row.amount), text: text(row.name), by: doneBy.get(id) ?? null },
      )
    }),
    ...refunds.map((row) =>
      entry(`refund-${row.public_id}`, row, `refund_${row.state}`, {
        amount: Number(row.amount),
        text: text(row.reason),
        by: doneBy.get(String(row.public_id)) ?? null,
      }),
    ),
    ...messages.map((row) => {
      const id = String(row.outbox_public_id)
      const status = row.status === "skipped_no_provider" ? "skipped" : String(row.status)
      return entry(`message-${id}`, row, `message_${status}`, {
        message: {
          id,
          type: String(row.type),
          channel: row.channel === "sms" || row.channel === "telegram" ? row.channel : "email",
          recipient: String(row.recipient),
        },
      })
    }),
  ]
  return all.sort((a, b) => b.at - a.at)
}
