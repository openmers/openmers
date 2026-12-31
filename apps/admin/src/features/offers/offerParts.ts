import { m } from "../../paraglide/messages.js"

const PARTS: Record<string, string> = {
  text: m.offers_part_text(),
  code: m.offers_part_code(),
  button: m.offers_part_button(),
  countdown: m.offers_part_countdown(),
  close: m.offers_part_close(),
}

/** What the admin calls a picked part of a sales tool; `null` for anything else of the shop. */
export function offerPart(selector: string): string | null {
  if (!selector.startsWith("[data-offer=")) return null
  const part = /\[data-offer-part="([^"]+)"\]/.exec(selector)?.[1]
  return part ? (PARTS[part] ?? part) : m.offers_part_whole()
}
