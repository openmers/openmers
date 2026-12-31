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

/** The sales tools that are live, or start within ten minutes; the shop looks at the times itself. */
export const shopCatalogOffers = procedure.output(z.object({ items: z.array(shopOffer) }))

export const shopOffers = {
  /** Any one of them by its id, live or not: what the admin's preview shows. */
  preview: procedure.input(z.object({ id })).output(z.object({ item: shopOffer.nullable() })),
  /** Counts a look, a click or a close; nothing about the visitor is kept. */
  record: procedure
    .input(z.object({ id, event: z.enum(OFFER_EVENTS) }))
    .output(z.object({ ok: z.literal(true) })),
}
