import { m } from "../../paraglide/messages.js"

const PARTS: Record<string, string> = {
  text: m.offers_part_text(),
  code: m.offers_part_code(),
  button: m.offers_part_button(),
  countdown: m.offers_part_countdown(),
  close: m.offers_part_close(),
  title: m.offers_title_field(),
  heading: m.offers_title_field(),
  price: m.price(),
  subtitle: m.offers_subtitle(),
  badge: m.offers_badge(),
  image: m.offers_part_image(),
  topText: m.offers_top_text(),
  progress: m.offers_rewards(),
  empty: m.offers_empty_text(),
  items: m.products(),
  suggestions: m.offers_suggestions(),
  coupon: m.offers_coupon_field(),
  savings: m.offers_savings(),
  subtotal: m.subtotal(),
  note: m.offers_note(),
  checkout: m.offers_checkout_label(),
  teaser: m.offers_teaser(),
  email: m.offers_part_email(),
  legal: m.offers_legal(),
  prizes: m.offers_prizes(),
  answers: m.offers_answers(),
  decline: m.offers_decline(),
  successHeading: m.offers_part_success_heading(),
  successText: m.offers_part_success_text(),
  successButton: m.offers_part_success_button(),
  reminder: m.offers_reminder(),
}

/** What the admin calls a picked part of a sales tool; `null` for anything else of the shop. */
export function offerPart(selector: string): string | null {
  if (!selector.startsWith("[data-offer=")) return null
  const part = /\[data-offer-part="([^"]+)"\]/.exec(selector)?.[1]
  const item = /^items\.(\d+)$/.exec(part ?? "")?.[1]
  if (item) return m.offers_part_item({ number: Number(item) + 1 })
  const tier = /^tiers\.(\d+)$/.exec(part ?? "")?.[1]
  if (tier) return m.offers_part_tier({ number: Number(tier) + 1 })
  return part ? (PARTS[part] ?? part) : m.offers_part_whole()
}
