import { sql } from "drizzle-orm"
import { ANONYMOUS_ACTOR, type CtxActor } from "../../ctx"
import { affected, type Platform, sqlStatement } from "../../platform"
import { auditStatement } from "../audit"
import { auditActorOf } from "../customers/account/auditActor"
import { findGiftCardByPublicId } from "./read"
import { GiftCardError, type GiftCardView } from "./types"

export type VoidGiftCardInput = {
  publicId: string
  channelId: number
  actor?: CtxActor
  now?: number
  requestId?: string
}

/** Voids an active gift card; redeemed or already-void cards answer `CONFLICT`. */
export async function voidGiftCard(
  platform: Pick<Platform, "atomic" | "batch" | "db">,
  input: VoidGiftCardInput,
): Promise<GiftCardView> {
  const card = await findGiftCardByPublicId(platform, input.publicId, input.channelId)
  if (!card) throw new GiftCardError("NOT_FOUND", "gift card not found")
  if (card.status !== "active") {
    throw new GiftCardError("CONFLICT", "gift card is not active")
  }
  const now = input.now ?? Date.now()
  const actor = input.actor ?? ANONYMOUS_ACTOR
  const active = sql`EXISTS (SELECT 1 FROM "gift_cards"
    WHERE "public_id" = ${input.publicId} AND "channel_id" = ${input.channelId}
      AND "status" = 'active')`
  const result = await platform.atomic([
    auditStatement(
      platform.db,
      {
        actor: auditActorOf(actor),
        action: "giftCards:void",
        entityType: "gift_card",
        entityPublicId: input.publicId,
        channelId: input.channelId,
        before: { status: card.status },
        after: { status: "void" },
        requestId: input.requestId,
      },
      now,
      active,
    ),
    sqlStatement(sql`UPDATE "gift_cards" SET "status" = 'void'
      WHERE "public_id" = ${input.publicId} AND "channel_id" = ${input.channelId}
        AND "status" = 'active'`),
  ])
  if (!affected(result, 1)) {
    const current = await findGiftCardByPublicId(platform, input.publicId, input.channelId)
    if (!current) throw new GiftCardError("NOT_FOUND", "gift card not found")
    throw new GiftCardError("CONFLICT", "gift card is not active")
  }
  return (
    (await findGiftCardByPublicId(platform, input.publicId, input.channelId)) ?? {
      ...card,
      status: "void",
    }
  )
}
