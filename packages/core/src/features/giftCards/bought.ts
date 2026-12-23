import { sql } from "drizzle-orm"
import { type Platform, sqlStatement } from "../../platform"
import { type DigitalOrderRef, PAID, RETURNED } from "../digital/entitlements"
import { newPublicId, PUBLIC_ID_PREFIXES } from "../ids"
import { type GiftCardCodes, giftCardLast4, hashGiftCardCode, normalizeGiftCardCode } from "./codes"
import { toGiftCardView, VIEW_COLUMNS } from "./read"
import type { GiftCardStatus } from "./types"

/** Cards written per statement, so its bound JSON stays small. */
const CHUNK = 500

export type BoughtGiftCard = {
  /** `null` when the server secret changed since: the code can no longer be shown, but it works. */
  code: string | null
  last4: string
  amount: number
  currency: string
  status: GiftCardStatus
}

type Ctx = { platform: Pick<Platform, "atomic" | "batch">; now: number }

/**
 * Creates the missing cards of a paid order, one per piece, then lists all of its cards. Called when
 * the buyer opens the order, like downloads. A card is worth what was paid for the piece, so a
 * discount never creates money. Idempotent: line and position are unique.
 */
export async function boughtGiftCards(
  ctx: Ctx,
  codes: GiftCardCodes,
  order: DigitalOrderRef,
): Promise<BoughtGiftCard[]> {
  const ofOrder = sql`o."public_id" = ${order.orderPublicId} AND o."channel_id" = ${order.channelId}`
  const readCards = sqlStatement(sql`SELECT ${VIEW_COLUMNS}, g."code_hash", g."position",
      l."public_id" AS "line"
    FROM "gift_cards" g JOIN "order_lines" l ON l."id" = g."order_line_id"
    JOIN "orders" o ON o."id" = l."order_id" WHERE ${ofOrder} ORDER BY l."id", g."position"`)
  const [lines = [], existing = []] = await ctx.platform.batch([
    sqlStatement(sql`SELECT l."id", l."public_id", l."unit_price_gross", o."currency", o."number",
        l."quantity" - ${RETURNED} AS "pieces"
      FROM "order_lines" l JOIN "orders" o ON o."id" = l."order_id"
      WHERE ${ofOrder} AND ${PAID} AND l."gift_card" = 1 AND l."unit_price_gross" > 0`),
    readCards,
  ])
  const have = new Set(existing.map((card) => `${card.line}:${card.position}`))
  let created = false
  for (const line of lines) {
    const missing = Array.from({ length: Number(line.pieces) }, (_, position) => position).filter(
      (position) => !have.has(`${line.public_id}:${position}`),
    )
    for (let at = 0; at < missing.length; at += CHUNK) {
      const cards = await Promise.all(
        missing.slice(at, at + CHUNK).map(async (position) => {
          const code = normalizeGiftCardCode(await codes(String(line.public_id), position))
          return {
            id: newPublicId(PUBLIC_ID_PREFIXES.gift_cards),
            position,
            hash: await hashGiftCardCode(code),
            last4: giftCardLast4(code),
          }
        }),
      )
      created = true
      await ctx.platform.atomic([
        sqlStatement(sql`INSERT INTO "gift_cards" ("public_id", "channel_id", "code_hash",
            "code_last4", "amount", "currency", "note", "status", "order_line_id", "position",
            "created_by", "created_at")
          SELECT json_extract(value, '$.id'), ${order.channelId}, json_extract(value, '$.hash'),
            json_extract(value, '$.last4'), ${line.unit_price_gross}, ${line.currency},
            ${`Order ${line.number}`}, 'active', ${line.id}, json_extract(value, '$.position'),
            (SELECT min("id") FROM "admin_users"), ${ctx.now}
          FROM json_each(${JSON.stringify(cards)}) WHERE 1 = 1
          ON CONFLICT DO NOTHING`),
      ])
    }
  }
  const rows = created ? ((await ctx.platform.batch([readCards]))[0] ?? []) : existing
  return Promise.all(
    rows.map(async (row) => {
      const { codeLast4: last4, amount, currency, status } = toGiftCardView(row)
      const code = await codes(String(row.line), Number(row.position))
      const known = (await hashGiftCardCode(normalizeGiftCardCode(code))) === String(row.code_hash)
      return { code: known ? code : null, last4, amount, currency, status }
    }),
  )
}
