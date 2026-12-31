import { z } from "zod"
import { OFFER_EVENTS, OFFER_KINDS, offerAudience } from "../shared/offers"
import { procedure } from "../shared/procedure"

const id = z.string().min(1).max(64)

/** One sales tool as the shop draws it. */
export const shopOffer = z.object({
  id: z.string(),
  kind: z.enum(OFFER_KINDS),
  startsAt: z.number().int().nullable(),
  endsAt: z.number().int().nullable(),
  config: z.record(z.string(), z.unknown()),
  audience: offerAudience,
  /** Pages of the products it shows; one that left the shop is missing. */
  products: z.array(z.object({ id: z.string(), slug: z.string() })),
})

const token = z.string().min(5).max(200)
/** A guest's order by the token of its link, or the signed-in customer's own. */
const order = z.union([z.object({ token }), z.object({ orderId: id })])

/** Where an order stands with the products offered after it. */
const after = z.object({
  /** The offer to answer now; `null` when there is none, or none left. */
  item: z
    .object({
      offer: shopOffer,
      step: z.number().int(),
      /** Last moment it can be taken. */
      until: z.number().int(),
    })
    .nullable(),
  /** How many were taken and wait in the cart. */
  accepted: z.number().int(),
})

/** The sales tools that are live, or start within ten minutes; the shop looks at the times itself. */
export const shopCatalogOffers = procedure.output(z.object({ items: z.array(shopOffer) }))

export const shopOffers = {
  /** Any one of them by its id, live or not: what the admin's preview shows. */
  preview: procedure
    .input(
      z.object({
        id,
        /** Settings that are typed but not saved yet; what does not fit is left out as a whole. */
        config: z.record(z.string().max(60), z.unknown()).optional(),
      }),
    )
    .output(z.object({ item: shopOffer.nullable() })),
  /** Leaves an e-mail address in a pop-up; the same address gets the same answer again. */
  signUp: procedure
    .input(
      z.object({
        id,
        email: z.string().trim().max(254),
        name: z.string().trim().max(100).optional(),
      }),
    )
    .output(
      z.object({
        /** The slice of a wheel, from 0. */
        prize: z.number().int().nullable(),
        code: z.string().nullable(),
        /** Last moment the code works. */
        expiresAt: z.number().int().nullable(),
      }),
    ),
  /** The product offered after this order, if any. */
  after: procedure.input(order).output(after),
  /** Takes it or not. A yes puts it into the cart with its discount, ready to be paid. */
  answer: procedure
    .input(
      order.and(
        z.object({
          id,
          step: z.number().int().min(0).max(10),
          /** The variant taken; without it the answer is no. */
          variant: id.optional(),
        }),
      ),
    )
    .output(after),
  /** Counts a look, a click or a close; nothing about the visitor is kept. */
  record: procedure
    .input(z.object({ id, event: z.enum(OFFER_EVENTS) }))
    .output(z.object({ ok: z.literal(true) })),
}
