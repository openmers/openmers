import { z } from "zod"
import { BANNER_DECORS } from "./banner"
import { offerColor, offerCountdown, offerHref, offerText } from "./fields"

export const POPUP_KINDS = [
  "signup",
  "wheel",
  "scratch",
  "message",
  "products",
  "quiz",
  "age",
] as const
export type PopupKind = (typeof POPUP_KINDS)[number]
export const POPUP_REWARDS = ["none", "percent", "amount", "shipping"] as const
export const POPUP_STEPS = ["teaser", "window", "success", "reminder"] as const
export type PopupStep = (typeof POPUP_STEPS)[number]

/** Where a pop-up asks for an e-mail address and answers with a code of the visitor's own. */
export const asksEmail = (type: PopupKind) =>
  type === "signup" || type === "wheel" || type === "scratch"

const reward = {
  reward: z.enum(POPUP_REWARDS).default("percent").describe("What the code gives."),
  bp: z.number().int().min(1).max(10_000).default(1000).describe("For percent: 1000 = 10%."),
  amount: z.number().int().min(1).default(1000).describe("For amount, in minor units."),
}

/** Color of a slice of the wheel: neighbors of the accent, dark enough for white letters on any of them. */
export function sliceColor(index: number): string {
  const turn = [0, 45, -45, 90, -90, 20, 65, -65][index % 8]
  return `oklch(from var(--offer-accent) ${index % 2 === 0 ? 0.5 : 0.57} c calc(h + ${turn}))`
}

export const popupPrize = z.object({
  label: offerText(40).default("").describe("On the slice, such as 10% off or Next time."),
  ...reward,
  weight: z.number().int().min(0).max(100).default(10).describe("How often it comes, by share."),
})
export type PopupPrize = z.infer<typeof popupPrize>

export const popupAnswer = z.object({
  text: offerText(80).default(""),
  href: offerHref.default("").describe("Page that fits this answer, such as /collections/tea."),
})

/** A window over the shop, from the moment it opens to the reminder that stays. */
export const popupConfig = z.object({
  type: z
    .enum(POPUP_KINDS)
    .default("signup")
    .describe(
      "signup, wheel and scratch ask for an e-mail and give a code; message has a button; products shows `products`; quiz asks one question; age asks before the shop is shown.",
    ),
  // when it opens: whichever comes first
  afterSeconds: z.number().int().min(0).max(600).nullable().default(5).describe("null = not."),
  onScroll: z
    .number()
    .int()
    .min(1)
    .max(100)
    .nullable()
    .default(null)
    .describe("Percent of the page scrolled; null = not."),
  onExit: z.boolean().default(false).describe("When the pointer leaves the page to close it."),
  onAdd: z.boolean().default(false).describe("After a product was added to the cart."),
  again: z
    .enum(["always", "visit", "days", "never"])
    .default("days")
    .describe("When one who closed it sees it again. One who signed up does not."),
  againDays: z.number().int().min(1).max(365).default(7),
  sources: z
    .array(z.string().trim().min(1).max(100))
    .max(20)
    .default([])
    .describe("Only for visitors from these, by utm_source or referring site, such as instagram."),
  // the small button before it
  teaser: z.boolean().default(false).describe("A small button shows first and opens the window."),
  teaserText: offerText(60).default(""),
  teaserSide: z.enum(["start", "end"]).default("start"),
  // the window
  place: z.enum(["center", "corner", "full"]).default("center"),
  size: z.enum(["small", "normal", "large"]).default("normal"),
  image: offerHref
    .default("")
    .describe("Address of a picture from the shop's media; empty = none."),
  imagePlace: z.enum(["top", "side", "back"]).default("side"),
  badge: offerText(40).default(""),
  heading: offerText(120).default(""),
  text: offerText(400).default(""),
  askName: z.boolean().default(false),
  buttonLabel: offerText(60).default(""),
  buttonHref: offerHref.default("").describe("For message."),
  code: offerText(64).default("").describe("For message: a code to copy that already exists."),
  declineLabel: offerText(60).default("").describe("Link that closes it; empty = only the cross."),
  legalText: offerText(300)
    .default("")
    .describe("Below the e-mail field; empty = a ready sentence that asks for consent."),
  countdown: offerCountdown.default(() => offerCountdown.parse({})),
  products: z.array(z.string().min(1).max(64)).max(6).default([]).describe("Public ids."),
  answers: z.array(popupAnswer).max(6).default([]).describe("For quiz."),
  prizes: z.array(popupPrize).max(8).default([]).describe("For wheel: its slices."),
  minAge: z.number().int().min(1).max(99).default(18).describe("For age."),
  // what a sign-up gets
  ...reward,
  minAmount: z.number().int().min(0).default(0).describe("Least order of the code; 0 = any."),
  codePrefix: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9]{0,12}$/, "letters and digits")
    .default("")
    .describe("First letters of every code."),
  codeDays: z.number().int().min(0).max(365).default(0).describe("Days a code works; 0 = always."),
  mailCode: z.boolean().default(true).describe("Sends the code by e-mail too."),
  successHeading: offerText(120).default(""),
  successText: offerText(400).default(""),
  successLabel: offerText(60).default("").describe("Button after it; empty = Start shopping."),
  successHref: offerHref.default("").describe("Empty = it only closes."),
  reminder: z.boolean().default(true).describe("The code stays on the page as a small tab."),
  // the look
  decor: z.enum(BANNER_DECORS).default("none"),
  background: offerColor.default(null),
  color: offerColor.default(null).describe("Color of the text."),
  accent: offerColor.default(null).describe("Button, badge and the slices of the wheel."),
  accentText: offerColor.default(null),
})
export type PopupConfig = z.infer<typeof popupConfig>

export type PopupReward = Pick<PopupConfig, "reward" | "bp" | "amount">

/** The rewards that need a code, each with the slice it belongs to; `null` for a pop-up without slices. */
export function popupRewards(config: PopupConfig): (PopupReward & { prize: number | null })[] {
  if (!asksEmail(config.type)) return []
  const { reward, bp, amount } = config
  const all =
    config.type === "wheel"
      ? config.prizes.map((prize, index) => ({ ...prize, prize: index }))
      : [{ reward, bp, amount, prize: null }]
  return all
    .filter((one) => one.reward !== "none")
    .map(({ reward, bp, amount, prize }) => ({ reward, bp, amount, prize }))
}
