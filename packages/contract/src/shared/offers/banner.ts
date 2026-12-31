import { z } from "zod"
import { offerColor, offerCountdown, offerHref, offerText } from "./fields"

export const BANNER_DECORS = [
  "none",
  "sparkles",
  "snow",
  "hearts",
  "confetti",
  "stars",
  "leaves",
] as const
export const BANNER_PLACES = ["top", "bottom"] as const
export const BANNER_SIZES = ["slim", "normal", "large"] as const

/** A strip across the shop with a message, and what goes with it. */
export const bannerConfig = z.object({
  text: offerText(300).default(""),
  code: offerText(64).default("").describe("Discount code, copied with a tap; empty = none."),
  buttonLabel: offerText(60).default("").describe("Empty = no button."),
  buttonHref: offerHref.default(""),
  countdown: offerCountdown.default(() => offerCountdown.parse({})),
  ticker: z.boolean().default(false).describe("The message runs across the strip."),
  decor: z.enum(BANNER_DECORS).default("none").describe("Small drawings behind the message."),
  place: z.enum(BANNER_PLACES).default("top"),
  sticky: z.boolean().default(false).describe("Stays in view while the page scrolls."),
  closable: z.boolean().default(false).describe("Visitors can close it; it stays closed for them."),
  size: z.enum(BANNER_SIZES).default("normal"),
  background: offerColor.default(null),
  backgroundEnd: offerColor
    .default(null)
    .describe("With `background`: the color flows into this one."),
  color: offerColor.default(null).describe("Color of the text."),
  buttonColor: offerColor.default(null),
  buttonTextColor: offerColor.default(null),
})
export type BannerConfig = z.infer<typeof bannerConfig>
