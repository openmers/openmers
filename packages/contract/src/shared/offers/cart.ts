import { z } from "zod"
import { offerColor, offerText } from "./fields"

export const CART_REWARDS = ["shipping", "percent", "amount", "gift"] as const
export const CART_PROGRESS_LOOKS = ["bar", "steps", "segments"] as const

/** What the buyer gets once the cart is worth, or holds, this much. */
export const cartTier = z.object({
  at: z
    .number()
    .int()
    .min(1)
    .describe("Subtotal in minor units of the shop's own currency, or a number of items."),
  reward: z
    .enum(CART_REWARDS)
    .describe("shipping: free; percent or amount: off the order; gift: `product`."),
  bp: z.number().int().min(1).max(10_000).default(1000).describe("For percent: 1000 = 10%."),
  amount: z.number().int().min(1).default(1000).describe("For amount, in minor units."),
  product: z.string().max(64).default("").describe("For gift: public id of what is given."),
  label: offerText(60).min(1).describe("What buyers read, such as Free shipping."),
})
export type CartTier = z.infer<typeof cartTier>

/** The cart that slides in from the side, with rewards that a growing cart reaches. */
export const cartConfig = z.object({
  title: offerText(80).default("").describe("Empty = Cart, in the visitor's language."),
  topText: offerText(200).default("").describe("Strip at the top of it; empty = none."),
  opensOnAdd: z
    .boolean()
    .default(true)
    .describe("Slides in when a product is added; else only from the cart link."),
  basis: z.enum(["amount", "quantity"]).default("amount").describe("What the rewards count."),
  tiers: z
    .array(cartTier)
    .max(4)
    .default([])
    .describe("Rewards, smallest first. The shop gives them by itself while this is live."),
  progressLook: z.enum(CART_PROGRESS_LOOKS).default("bar"),
  remainingText: offerText(120)
    .default("")
    .describe("With {left} and {reward} in it; empty = a ready sentence."),
  doneText: offerText(120).default("").describe("Once every reward is reached."),
  suggestTitle: offerText(80).default(""),
  suggestions: z
    .array(z.string().min(1).max(64))
    .max(8)
    .default([])
    .describe("Public ids of products offered under the items; those in the cart are left out."),
  coupon: z.boolean().default(true).describe("A field for a discount code."),
  savings: z.boolean().default(true).describe("Shows what the buyer saves in all."),
  note: offerText(300).default("").describe("Small text above the checkout button."),
  checkoutLabel: offerText(60).default("").describe("Empty = Checkout, in the visitor's language."),
  emptyText: offerText(200).default(""),
  background: offerColor.default(null),
  color: offerColor.default(null).describe("Color of the text."),
  accent: offerColor.default(null).describe("Progress bar and savings."),
  buttonColor: offerColor.default(null),
  buttonTextColor: offerColor.default(null),
})
export type CartConfig = z.infer<typeof cartConfig>
