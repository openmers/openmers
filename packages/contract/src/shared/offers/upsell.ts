import { z } from "zod"
import { offerColor, offerCountdown, offerText } from "./fields"

const id = z.string().min(1).max(64)

/** A product offered along with another one. */
export const upsellItem = z.object({
  product: id.describe("Public id."),
  title: offerText(80).default("").describe("Empty = the name of the product."),
  subtitle: offerText(120).default(""),
  badge: offerText(40).default("").describe("Small label such as Goes well with it; empty = none."),
  selected: z.boolean().default(false).describe("Ticked when the page opens."),
  discount: z
    .enum(["none", "percent", "amount"])
    .default("none")
    .describe("Only when it is bought together with a product this is for."),
  bp: z.number().int().min(1).max(10_000).default(1000).describe("For percent: 1000 = 10%."),
  amount: z.number().int().min(1).default(100).describe("For amount, in minor units."),
})
export type UpsellItem = z.infer<typeof upsellItem>

/** Extras a buyer ticks beside the add to cart button. */
export const upsellConfig = z.object({
  products: z.array(id).max(100).default([]).describe("Public ids of the products it stands at."),
  collections: z
    .array(id)
    .max(50)
    .default([])
    .describe("Public ids. Without products and collections it stands at every product."),
  hiddenProducts: z.array(id).max(100).default([]).describe("Not at these products."),
  items: z.array(upsellItem).max(8).default([]).describe("The extras, in order."),
  heading: offerText(120).default(""),
  control: z.enum(["checkbox", "switch"]).default("checkbox"),
  layout: z
    .enum(["list", "scroll"])
    .default("list")
    .describe("scroll: beside each other, to swipe through."),
  images: z.boolean().default(true),
  showTotal: z.boolean().default(true).describe("What the ticked extras cost together."),
  discountName: offerText(80)
    .default("")
    .describe("What the discount is called in the cart; empty = the heading, else the name."),
  countdown: offerCountdown.default(() => offerCountdown.parse({})),
  accent: offerColor.default(null).describe("Tick and border of a chosen one."),
  background: offerColor.default(null),
  badgeColor: offerColor.default(null),
  badgeTextColor: offerColor.default(null),
})
export type UpsellConfig = z.infer<typeof upsellConfig>
