import { sql } from "drizzle-orm"
import { type Platform, sqlStatement } from "../../platform"
import { toGiftCardView } from "./read"
import type { GiftCardView } from "./types"

export type ListGiftCardsInput = { channelId: number; limit?: number }

const DEFAULT_LIMIT = 200

/** Gift cards of one channel, newest first; code hashes never leave the database. */
export async function listGiftCards(
  platform: Pick<Platform, "batch">,
  input: ListGiftCardsInput,
): Promise<GiftCardView[]> {
  const limit = Math.min(Math.max(input.limit ?? DEFAULT_LIMIT, 1), DEFAULT_LIMIT)
  const [rows = []] = await platform.batch([
    sqlStatement(sql`SELECT g."public_id", g."amount", g."currency", g."note", g."code_last4",
        g."status", g."expires_at", g."redeemed_at", g."created_at",
        (SELECT c."public_id" FROM "customers" c WHERE c."id" = g."redeemed_by_customer_id")
          AS "redeemed_by_customer_id"
      FROM "gift_cards" g
      WHERE g."channel_id" = ${input.channelId}
      ORDER BY g."created_at" DESC, g."id" DESC
      LIMIT ${limit}`),
  ])
  return rows.map(toGiftCardView)
}
