import { z } from "zod"
import { offerColor, offerCountdown, offerText } from "./fields"

export const BUNDLE_MODES = ["quantity", "set", "mix"] as const
export const BUNDLE_DISCOUNTS = ["none", "percent", "amount", "price", "free"] as const

const ids = z.array(z.string().min(1).max(64))

/** One choice of an offer: this many, at this discount. */
export const bundleTier = z
  .object({
    quantity: z.number().int().min(1).max(999).default(1),
    discount: z
      .enum(BUNDLE_DISCOUNTS)
      .default("none")
      .describe(
        "percent: bp off all of them; amount: off each; price: what they cost together; free: how many of them, the cheapest, cost nothing.",
      ),
    bp: z.number().int().min(1).max(10_000).default(1000).describe("For percent: 1000 = 10%."),
    amount: z.number().int().min(1).default(100).describe("For amount, in minor units."),
    price: z.number().int().min(1).default(1000).describe("For price, in minor units."),
    free: z.number().int().min(1).max(998).default(1).describe("For free; less than `quantity`."),
    shipping: z.boolean().default(false).describe("Free shipping with this choice."),
    gift: z.string().max(64).default("").describe("Public id of a product given with this choice."),
    title: offerText(80).default("").describe("Empty = the number of pieces."),
    subtitle: offerText(120).default(""),
    badge: offerText(40).default("").describe("Small label such as Most popular; empty = none."),
    selected: z.boolean().default(false).describe("Chosen when the page opens."),
  })
  .refine((tier) => tier.discount !== "free" || tier.free < tier.quantity, {
    message: "free has to be less than quantity",
    path: ["free"],
  })
export type BundleTier = z.infer<typeof bundleTier>

/** Buying more, or things that belong together, costs less. */
export const bundleConfig = z.object({
  mode: z
    .enum(BUNDLE_MODES)
    .default("quantity")
    .describe(
      "quantity: more of one product; set: `items` together; mix: any of `products` and `collections`, counted together.",
    ),
  products: ids.max(100).default([]).describe("Public ids of the products it is for."),
  collections: ids
    .max(50)
    .default([])
    .describe(
      "Public ids. Without products and collections a quantity offer is for every product.",
    ),
  hiddenProducts: ids.max(100).default([]).describe("Public ids of products it is not for."),
  items: z
    .array(
      z.object({
        product: z.string().min(1).max(64),
        quantity: z.number().int().min(1).max(99).default(1),
      }),
    )
    .max(8)
    .default([])
    .describe("For set: the products in it, by public id."),
  tiers: z
    .array(bundleTier)
    .max(6)
    .default([])
    .describe("The choices, smallest first. A set uses the discount of the first one only."),
  heading: offerText(120).default(""),
  layout: z.enum(["list", "grid"]).default("list"),
  chooseVariants: z
    .boolean()
    .default(true)
    .describe("Buyers pick size or color of every piece, where the product has them."),
  showEach: z.boolean().default(true).describe("Shows what one piece costs."),
  buttonLabel: offerText(60)
    .default("")
    .describe("Empty = Add to cart, in the visitor's language."),
  discountName: offerText(80)
    .default("")
    .describe("What the discount is called in the cart; empty = the heading, else the name."),
  countdown: offerCountdown.default(() => offerCountdown.parse({})),
  accent: offerColor.default(null).describe("Border of the chosen one, and the button."),
  accentText: offerColor.default(null).describe("Text of the button."),
  background: offerColor.default(null).describe("Behind the choices."),
  badgeColor: offerColor.default(null),
  badgeTextColor: offerColor.default(null),
})
export type BundleConfig = z.infer<typeof bundleConfig>

type Scoped = { id: string; collections: readonly string[] }

/** Whether a list of products and collections takes this product in; empty lists take every one. */
export function offerCovers(
  config: { products: string[]; collections: string[]; hiddenProducts?: string[] },
  product: Scoped,
): boolean {
  const { products, collections, hiddenProducts } = config
  if (hiddenProducts?.includes(product.id)) return false
  if (products.length === 0 && collections.length === 0) return true
  return products.includes(product.id) || product.collections.some((id) => collections.includes(id))
}

/** Whether a quantity offer, a set or a mix is for this product. */
export function bundleHolds(config: BundleConfig, product: Scoped): boolean {
  const { mode, products, collections, items } = config
  if (mode === "set") return items.some((item) => item.product === product.id)
  // a mix without its products is not for the whole shop
  if (mode === "mix" && products.length + collections.length === 0) return false
  return offerCovers(config, product)
}
