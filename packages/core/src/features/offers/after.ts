import { type AfterConfig, afterGives, nextAfterStep } from "@openmers/contract"
import { offerAnswers, offers, products, productVariants } from "@openmers/db"
import { and, desc, eq } from "drizzle-orm"
import type { Ctx } from "../../ctx"
import { givePromotionCode } from "../promotions"
import { followsOrder, loadOrderFacts, type OrderFacts } from "./afterOrder"
import { type OfferRow, type ShopOffer, shopOfferOf, statusOf } from "./read"
import { countEvent } from "./stats"
import { OfferError } from "./types"

type AfterCtx = Pick<Ctx, "platform" | "channel" | "now" | "lang">
type OrderRef = { orderPublicId: string; customerId?: number }

export type AfterOffer = {
  item: { offer: ShopOffer; step: number; until: number } | null
  accepted: number
}

type Found = {
  order: OrderFacts
  row: OfferRow
  offer: ShopOffer
  config: AfterConfig
  step: number | null
}

const HOUR_MS = 3_600_000

/** The sales tool this order gets: the one already answered, else the newest that fits it. */
async function find(ctx: AfterCtx, ref: OrderRef): Promise<Found | null> {
  const { platform, channel, now } = ctx
  const order = await loadOrderFacts(platform, { ...ref, channelId: channel.id })
  if (!order) return null
  const rows = await platform.db
    .select()
    .from(offers)
    .where(
      and(eq(offers.channelId, channel.id), eq(offers.kind, "after"), eq(offers.state, "active")),
    )
    .orderBy(desc(offers.createdAt), desc(offers.id))
    .limit(50)
  const known = new Set(order.answers.map(({ offerId }) => offerId))
  const candidates = known.size > 0 ? rows.filter(({ id }) => known.has(id)) : rows
  for (const row of candidates) {
    if (statusOf(row, now) !== "live") continue
    const offer = await shopOfferOf(ctx, row)
    if (!offer) continue
    const config = offer.config as AfterConfig
    if (!followsOrder(config, order, now)) continue
    const answers = new Map(
      order.answers.filter((one) => one.offerId === row.id).map((one) => [one.step, one.accepted]),
    )
    const had = (index: number) =>
      offer.products.some(({ id, soldOut }) => id === config.steps[index]?.product && !soldOut)
    const step = nextAfterStep(config.steps, answers, had)
    if (step !== null || known.size > 0) return { order, row, offer, config, step }
  }
  return null
}

const view = (found: Found | null): AfterOffer => {
  if (!found) return { item: null, accepted: 0 }
  const { order, row, offer, config, step } = found
  const until = order.placedAt + config.minutes * 60_000
  const accepted = order.answers.filter((one) => one.accepted && one.offerId === row.id).length
  return { item: step === null ? null : { offer, step, until }, accepted }
}

/** What is offered after this order now. */
export const afterOffer = async (ctx: AfterCtx, ref: OrderRef) => view(await find(ctx, ref))

/** A taken offer, for the cart: what to put in, the code of its discount, and where the order went. */
export type AfterTaken = Pick<OrderFacts, "email" | "shippingAddress" | "billingAddress"> & {
  quantity: number
  code: string | null
  /** Forgets the answer, for when the product could not be put into the cart. */
  undo: () => Promise<void>
}

/**
 * Keeps the answer to the offer that is open right now. `null` when it was a no, or when a second press
 * came after the first; another offer than the open one is refused.
 */
export async function answerAfterOffer(
  ctx: AfterCtx,
  input: OrderRef & { publicId: string; step: number; variant?: string },
): Promise<AfterTaken | null> {
  const { platform, now } = ctx
  const found = await find(ctx, input)
  if (!found || found.row.publicId !== input.publicId) {
    throw new OfferError("NOT_FOUND", "nothing is offered after this order")
  }
  const { row, order, config } = found
  if (found.step !== input.step) return null
  const step = config.steps[input.step]
  if (!step) return null
  const accepted = input.variant !== undefined
  if (input.variant) {
    const [variant] = await platform.db
      .select({ product: products.publicId })
      .from(productVariants)
      .innerJoin(products, eq(products.id, productVariants.productId))
      .where(eq(productVariants.publicId, input.variant))
    if (variant?.product !== step.product) {
      throw new OfferError("INVALID_INPUT", "that is not the product offered")
    }
  }
  const key = { offerId: row.id, orderId: order.id, step: input.step }
  const [added] = await platform.atomic([
    platform.db
      .insert(offerAnswers)
      .values({ ...key, accepted, createdAt: now })
      .onConflictDoNothing()
      .toSQL(),
  ])
  if (!added) return null
  await platform.atomic([countEvent(platform.db, row.id, accepted ? "click" : "close", now)])
  if (!accepted) return null
  const promotion = afterGives(step)
    ? row.promotions[config.steps.filter(afterGives).indexOf(step)]
    : undefined
  const code = promotion
    ? await givePromotionCode(
        platform,
        { publicId: promotion, prefix: "", expiresAt: now + HOUR_MS },
        now,
      )
    : null
  const { email, shippingAddress, billingAddress } = order
  return {
    quantity: step.quantity,
    code,
    email,
    shippingAddress,
    billingAddress,
    undo: async () => {
      await platform.atomic([
        platform.db
          .delete(offerAnswers)
          .where(
            and(
              eq(offerAnswers.offerId, key.offerId),
              eq(offerAnswers.orderId, key.orderId),
              eq(offerAnswers.step, key.step),
            ),
          )
          .toSQL(),
      ])
    },
  }
}
