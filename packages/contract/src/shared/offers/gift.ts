import { z } from "zod"
import { offerColor, offerCountdown, offerText } from "./fields"

const ids = z.array(z.string().min(1).max(64))

/** A product the shop puts into the cart for nothing. */
export const giftConfig = z.object({
  product: z.string().max(64).default("").describe("Public id of what is given."),
  variant: z
    .string()
    .max(64)
    .default("")
    .describe("Public id of the size or color given; empty = the first one of the product."),
  basis: z.enum(["quantity", "amount"]).default("quantity").describe("What `at` counts."),
  at: z
    .number()
    .int()
    .min(1)
    .default(1)
    .describe("From how many items on, or from what amount on in minor units. One per order."),
  products: ids
    .max(100)
    .default([])
    .describe("Public ids of the products that count; without them and `collections` all do."),
  collections: ids.max(50).default([]).describe("Public ids of the collections that count."),
  showOnProduct: z
    .boolean()
    .default(true)
    .describe("Told on the pages of the products that count."),
  heading: offerText(120).default("").describe("Empty = Free gift, in the visitor's language."),
  subtitle: offerText(160)
    .default("")
    .describe("Empty = a ready sentence that says when it is given."),
  badge: offerText(40).default("").describe("Empty = Free, in the visitor's language."),
  showWorth: z.boolean().default(true).describe("Shows its usual price, struck through."),
  countdown: offerCountdown.default(() => offerCountdown.parse({})),
  background: offerColor.default(null),
  color: offerColor.default(null).describe("Color of the text."),
  accent: offerColor.default(null).describe("Border and badge."),
  accentText: offerColor.default(null).describe("Text of the badge."),
})
export type GiftConfig = z.infer<typeof giftConfig>
