import { z } from "zod"

// Pieces the sales tools share. Every field has a default, so a new one starts from `{}` and a record
// saved before a field existed still reads.

export const offerColor = z
  .string()
  .regex(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, "a hex color such as #1a73e8")
  .nullable()
  .describe("Hex color such as #1a73e8; null follows the theme.")

/** An address of the shop (`/sale`) or a full https one; nothing a browser would run. */
export const offerHref = z
  .string()
  .trim()
  .max(500)
  .regex(
    /^(?:$|\/(?![/\\])[^\s\\]*$|https:\/\/[^\s\\]+$)/,
    "a path such as /sale or an https address",
  )

export const offerText = (max: number) => z.string().trim().max(max)

export const COUNTDOWNS = ["none", "date", "day", "visitor"] as const
export const offerCountdown = z.object({
  kind: z
    .enum(COUNTDOWNS)
    .default("none")
    .describe(
      "date: to `until`; day: to midnight, every day; visitor: `minutes` from the first look.",
    ),
  until: z.number().int().min(0).nullable().default(null).describe("Epoch ms, for `date`."),
  minutes: z.number().int().min(1).max(43_200).default(15).describe("For `visitor`."),
})
export type OfferCountdown = z.infer<typeof offerCountdown>

export const OFFER_PAGES = ["home", "product", "collection", "cart", "other"] as const
export type OfferPage = (typeof OFFER_PAGES)[number]

const paths = z.array(z.string().trim().startsWith("/").max(300)).max(50)

/** Who sees it, and where. */
export const offerAudience = z.object({
  pages: z
    .array(z.enum(OFFER_PAGES))
    .max(OFFER_PAGES.length)
    .default([])
    .describe("Kinds of pages it shows on; empty = every page. The checkout never shows any."),
  paths: paths
    .default([])
    .describe("Also on these addresses, such as /products/mug; a * at the end takes all below."),
  hiddenPaths: paths.default([]).describe("Never on these addresses."),
  device: z.enum(["all", "desktop", "mobile"]).default("all"),
  visitors: z
    .enum(["all", "new", "returning"])
    .default("all")
    .describe("new: on the first visit of the browser."),
  countries: z
    .array(z.string().regex(/^[A-Z]{2}$/))
    .max(250)
    .default([])
    .describe("Two-letter codes; empty = everywhere."),
  langs: z.array(z.string().min(2).max(16)).max(50).default([]).describe("Languages; empty = all."),
})
export type OfferAudience = z.infer<typeof offerAudience>
