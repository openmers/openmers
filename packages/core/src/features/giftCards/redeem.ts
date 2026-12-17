import { storeCreditEntries } from "@openmers/db"
import { sql } from "drizzle-orm"
import { affected, guardedInsertStatement, type Platform, sqlStatement } from "../../platform"
import { newPublicId, PUBLIC_ID_PREFIXES } from "../ids"
import { getBalance } from "../storeCredit"
import { hashGiftCardCode, isGiftCardCode, normalizeGiftCardCode } from "./codes"
import { findGiftCardByHash } from "./read"
import { GiftCardError } from "./types"

export type RedeemGiftCardInput = {
  /** Internal customer id of the signed-in session customer. */
  customerId: number
  code: string
  channelId: number
  now?: number
}

export type RedeemGiftCardResult = {
  amount: number
  currency: string
  balance: number
}

function invalidCode(): GiftCardError {
  return new GiftCardError("INVALID_INPUT", "invalid gift card code")
}

/**
 * Redeems a gift card into the customer's store credit ledger exactly once. The guarded ledger insert
 * and the active → redeemed update run in one `atomic()`: a second or concurrent redeem writes nothing
 * and gets the same generic `INVALID_INPUT` as a wrong, used, expired or void code.
 *
 * ponytail: no rate limit on redemption attempts; add a throttle at the API layer when abuse appears.
 */
export async function redeemGiftCard(
  platform: Pick<Platform, "atomic" | "batch">,
  input: RedeemGiftCardInput,
): Promise<RedeemGiftCardResult> {
  const now = input.now ?? Date.now()
  const normalized = normalizeGiftCardCode(input.code)
  if (!isGiftCardCode(normalized)) throw invalidCode()
  const card = await findGiftCardByHash(platform, await hashGiftCardCode(normalized))
  if (
    !card ||
    card.channelId !== input.channelId ||
    card.status !== "active" ||
    (card.expiresAt !== null && card.expiresAt <= now)
  ) {
    throw invalidCode()
  }

  const [customerRows = []] = await platform.batch([
    sqlStatement(sql`SELECT 1 AS "found" FROM "customers" c
      WHERE c."id" = ${input.customerId}
        AND EXISTS (SELECT 1 FROM "customer_channels" cc
          WHERE cc."customer_id" = c."id" AND cc."channel_id" = ${input.channelId})`),
  ])
  if (!customerRows[0]) throw invalidCode()

  const guard = sql`EXISTS (SELECT 1 FROM "gift_cards"
    WHERE "id" = ${card.id} AND "channel_id" = ${input.channelId} AND "status" = 'active'
      AND ("expires_at" IS NULL OR "expires_at" > ${now}))`
  const result = await platform.atomic([
    guardedInsertStatement(
      storeCreditEntries,
      {
        publicId: newPublicId(PUBLIC_ID_PREFIXES.store_credit_entries),
        channelId: card.channelId,
        customerId: input.customerId,
        amount: card.amount,
        currency: card.currency,
        reason: `Gift card ••••${card.codeLast4}`,
        orderId: null,
        createdBy: null,
        createdAt: now,
      },
      guard,
    ),
    sqlStatement(sql`UPDATE "gift_cards"
      SET "status" = 'redeemed', "redeemed_by_customer_id" = ${input.customerId},
        "redeemed_at" = ${now}
      WHERE "id" = ${card.id} AND "channel_id" = ${input.channelId} AND "status" = 'active'
        AND ("expires_at" IS NULL OR "expires_at" > ${now})`),
  ])
  if (!affected(result, 0) || !affected(result, 1)) throw invalidCode()

  const balance = await getBalance(platform, input.customerId, card.currency)
  return { amount: card.amount, currency: card.currency, balance }
}
