import { z } from "zod"
import { offerColor, offerText } from "./fields"

const id = z.string().min(1).max(64)

/** One product offered after the order. */
export const afterStep = z.object({
  when: z
    .enum(["always", "accepted", "declined"])
    .default("always")
    .describe(
      "Shown whatever was said to the offer before it, only after a yes, or only after a no: a cheaper one, say. The first is always shown.",
    ),
  product: z.string().max(64).default("").describe("Public id."),
  quantity: z.number().int().min(1).max(10).default(1),
  heading: offerText(120).default("").describe("Empty = the name of the product."),
  text: offerText(300).default(""),
  badge: offerText(40).default(""),
  discount: z.enum(["none", "percent", "amount"]).default("percent"),
  bp: z.number().int().min(1).max(10_000).default(2000).describe("For percent: 2000 = 20%."),
  amount: z.number().int().min(1).default(100).describe("For amount: off each, in minor units."),
  shipping: z.boolean().default(false).describe("Its delivery is free too."),
  acceptLabel: offerText(60).default("").describe("Empty = a ready one."),
  declineLabel: offerText(60).default("").describe("Empty = a ready one."),
})
export type AfterStep = z.infer<typeof afterStep>

export const AFTER_STEPS = 3

/** Products offered on the page after an order, one after the other. */
export const afterConfig = z.object({
  products: z
    .array(id)
    .max(100)
    .default([])
    .describe("Public ids: only after an order with one of these."),
  collections: z
    .array(id)
    .max(50)
    .default([])
    .describe("Public ids. Without products and collections it is for every order."),
  minAmount: z.number().int().min(0).default(0).describe("Least total of the order, minor units."),
  customers: z.enum(["all", "new", "returning"]).default("all").describe("new: a first order."),
  countries: z
    .array(z.string().regex(/^[A-Z]{2}$/))
    .max(250)
    .default([])
    .describe("Where the order goes, two-letter codes; empty = everywhere."),
  minutes: z.number().int().min(5).max(1440).default(30).describe("How long after the order."),
  clock: z.boolean().default(true).describe("Shows the time that is left."),
  steps: z.array(afterStep).max(AFTER_STEPS).default([]).describe("The offers, in order."),
  background: offerColor.default(null),
  color: offerColor.default(null).describe("Color of the text."),
  accent: offerColor.default(null).describe("Button and badge."),
  accentText: offerColor.default(null),
})
export type AfterConfig = z.infer<typeof afterConfig>

export const afterGives = ({ discount, shipping, product }: AfterStep) =>
  Boolean(product) && (discount !== "none" || shipping)

/**
 * The offer that comes next, or `null` when the way is over. `answers` holds a yes or no by its place; what
 * cannot be `had` is passed over.
 */
export function nextAfterStep(
  steps: readonly Pick<AfterStep, "when">[],
  answers: ReadonlyMap<number, boolean>,
  had: (index: number) => boolean = () => true,
): number | null {
  let last: boolean | undefined
  for (const [index, { when }] of steps.entries()) {
    const said = answers.get(index)
    if (said !== undefined) last = said
    else if (!had(index)) continue
    else if (last === undefined || when === "always" || (when === "accepted") === last) return index
  }
  return null
}
