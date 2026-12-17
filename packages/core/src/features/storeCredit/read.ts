import { sql } from "drizzle-orm"
import { type Platform, sqlStatement } from "../../platform"
import { type StoreCreditEntryView, StoreCreditError } from "./types"

function toView(row: Record<string, unknown>): StoreCreditEntryView {
  return {
    id: Number(row.id),
    publicId: String(row.public_id),
    amount: Number(row.amount),
    currency: String(row.currency),
    reason: String(row.reason),
    orderId: row.order_id === null || row.order_id === undefined ? null : Number(row.order_id),
    createdBy:
      row.created_by === null || row.created_by === undefined ? null : Number(row.created_by),
    createdAt: Number(row.created_at),
  }
}

/** Sum of one customer's ledger in a currency (minor units). */
export async function getBalance(
  platform: Pick<Platform, "batch">,
  customerId: number,
  currency: string,
): Promise<number> {
  const [rows = []] = await platform.batch([
    sqlStatement(sql`SELECT COALESCE(SUM("amount"), 0) AS "balance" FROM "store_credit_entries"
      WHERE "customer_id" = ${customerId} AND "currency" = ${currency}`),
  ])
  return Number(rows[0]?.balance ?? 0)
}

/** One customer's ledger rows, newest first; an optional limit caps the result. */
export async function listEntries(
  platform: Pick<Platform, "batch">,
  customerId: number,
  currency?: string,
  limit?: number,
): Promise<StoreCreditEntryView[]> {
  const [rows = []] = await platform.batch([
    sqlStatement(sql`SELECT "id", "public_id", "amount", "currency", "reason", "order_id",
        "created_by", "created_at"
      FROM "store_credit_entries"
      WHERE "customer_id" = ${customerId}
        ${currency === undefined ? sql`` : sql`AND "currency" = ${currency}`}
      ORDER BY "created_at" DESC, "id" DESC
      ${limit === undefined ? sql`` : sql`LIMIT ${limit}`}`),
  ])
  return rows.map((row) => toView(row))
}

export type CreditCustomer = { id: number; publicId: string; state: string }

/** Customer through the channel link; unknown or outside the channel is `NOT_FOUND`. */
export async function resolveStoreCreditCustomer(
  platform: Pick<Platform, "batch">,
  input: { customerPublicId: string; channelId: number },
): Promise<CreditCustomer> {
  const [rows = []] = await platform.batch([
    sqlStatement(sql`SELECT c."id", c."public_id", c."state" FROM "customers" c
      WHERE c."public_id" = ${input.customerPublicId}
        AND EXISTS (SELECT 1 FROM "customer_channels" cc
          WHERE cc."customer_id" = c."id" AND cc."channel_id" = ${input.channelId})`),
  ])
  const row = rows[0]
  if (!row) throw new StoreCreditError("NOT_FOUND", "customer not found")
  return { id: Number(row.id), publicId: String(row.public_id), state: String(row.state) }
}
