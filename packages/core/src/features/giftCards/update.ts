import { sql } from "drizzle-orm"
import { affected, sqlStatement } from "../../platform"
import { auditStatement } from "../audit"
import { auditActorOf } from "../customers/account/auditActor"
import { normalizeExpiresAt, normalizeNote } from "./create"
import { findGiftCardByPublicId } from "./read"
import { type GiftCardCtx, GiftCardError, type GiftCardView } from "./types"

/** Changes the note or the last day of a card that was not used yet; its amount and code stay. */
export async function updateGiftCard(
  ctx: GiftCardCtx,
  input: { publicId: string; note?: string | null; expiresAt?: number | null },
): Promise<GiftCardView> {
  const { platform, now } = ctx
  const card = await findGiftCardByPublicId(platform, input.publicId, ctx.channelId)
  if (!card) throw new GiftCardError("NOT_FOUND", "gift card not found")
  const next = {
    note: input.note === undefined ? card.note : normalizeNote(input.note),
    // a day that has passed may stay, but cannot be newly set
    expiresAt:
      input.expiresAt === undefined || input.expiresAt === card.expiresAt
        ? card.expiresAt
        : normalizeExpiresAt(input.expiresAt, now),
  }
  const active = sql`"public_id" = ${input.publicId} AND "channel_id" = ${ctx.channelId}
    AND "status" = 'active'`
  const result = await platform.atomic([
    auditStatement(
      platform.db,
      {
        actor: auditActorOf(ctx.actor),
        action: "giftCards:update",
        entityType: "gift_card",
        entityPublicId: input.publicId,
        channelId: ctx.channelId,
        before: { note: card.note, expiresAt: card.expiresAt },
        after: next,
        requestId: ctx.requestId,
      },
      now,
      sql`EXISTS (SELECT 1 FROM "gift_cards" WHERE ${active})`,
    ),
    sqlStatement(sql`UPDATE "gift_cards" SET "note" = ${next.note},
      "expires_at" = ${next.expiresAt} WHERE ${active}`),
  ])
  if (!affected(result, 1)) throw new GiftCardError("CONFLICT", "gift card is not active")
  return (await findGiftCardByPublicId(platform, input.publicId, ctx.channelId)) ?? card
}
