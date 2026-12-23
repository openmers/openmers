import { sql } from "drizzle-orm"
import { type Platform, sqlStatement } from "../../platform"
import { PAID, RETURNED } from "../digital/entitlements"
import type { GiftCardStatus, GiftCardView } from "./types"

/** A bought card (alias `g`) works while its order is paid and its piece is not returned. */
export const NOT_BACKED = sql`g."order_line_id" IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM "order_lines" l JOIN "orders" o ON o."id" = l."order_id"
  WHERE l."id" = g."order_line_id" AND ${PAID} AND g."position" < l."quantity" - ${RETURNED})`

export const VIEW_COLUMNS = sql`
  g."public_id", g."amount", g."currency", g."note", g."code_last4",
  CASE WHEN g."status" = 'active' AND ${NOT_BACKED} THEN 'void' ELSE g."status" END AS "status",
  g."expires_at", g."redeemed_at", g."created_at",
  (SELECT c."public_id" FROM "customers" c WHERE c."id" = g."redeemed_by_customer_id")
    AS "redeemed_by_customer_id"`

export function toGiftCardView(row: Record<string, unknown>): GiftCardView {
  return {
    publicId: String(row.public_id),
    amount: Number(row.amount),
    currency: String(row.currency),
    note: row.note === null || row.note === undefined ? null : String(row.note),
    codeLast4: String(row.code_last4),
    status: String(row.status) as GiftCardStatus,
    expiresAt:
      row.expires_at === null || row.expires_at === undefined ? null : Number(row.expires_at),
    redeemedAt:
      row.redeemed_at === null || row.redeemed_at === undefined ? null : Number(row.redeemed_at),
    redeemedByCustomerId:
      row.redeemed_by_customer_id === null || row.redeemed_by_customer_id === undefined
        ? null
        : String(row.redeemed_by_customer_id),
    createdAt: Number(row.created_at),
  }
}

export type GiftCardRow = GiftCardView & {
  id: number
  channelId: number
  codeHash: string
}

export function toGiftCardRow(row: Record<string, unknown>): GiftCardRow {
  return {
    ...toGiftCardView(row),
    id: Number(row.id),
    channelId: Number(row.channel_id),
    codeHash: String(row.code_hash),
  }
}

/** One card by public id, scoped to the channel; `undefined` when missing. */
export async function findGiftCardByPublicId(
  platform: Pick<Platform, "batch">,
  publicId: string,
  channelId: number,
): Promise<GiftCardRow | undefined> {
  const [rows = []] = await platform.batch([
    sqlStatement(sql`SELECT g."id", g."channel_id", g."code_hash", ${VIEW_COLUMNS}
      FROM "gift_cards" g
      WHERE g."public_id" = ${publicId} AND g."channel_id" = ${channelId}`),
  ])
  return rows[0] ? toGiftCardRow(rows[0]) : undefined
}

/** One card by its normalized-code hash; `undefined` when unknown. */
export async function findGiftCardByHash(
  platform: Pick<Platform, "batch">,
  codeHash: string,
): Promise<GiftCardRow | undefined> {
  const [rows = []] = await platform.batch([
    sqlStatement(sql`SELECT g."id", g."channel_id", g."code_hash", ${VIEW_COLUMNS}
      FROM "gift_cards" g
      WHERE g."code_hash" = ${codeHash}`),
  ])
  return rows[0] ? toGiftCardRow(rows[0]) : undefined
}
