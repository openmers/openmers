import { formatDate } from "../../lib/format"
import { statusLabel } from "../../lib/statusLabel"
import { m } from "../../paraglide/messages.js"
import type { PriceList } from "./priceForm"

/** What sets a list apart, in one line: type, currency, tax, order, time and who it is for. */
export function priceListFacts(list: PriceList): string {
  const { startsAt, endsAt } = list
  const day = (time: number | null) => (time === null ? "…" : formatDate(time))
  return [
    statusLabel(list.type),
    list.currency,
    list.includesTax ? m.includes_tax() : null,
    m.priority_n({ priority: list.priority }),
    startsAt === null && endsAt === null ? null : `${day(startsAt)} – ${day(endsAt)}`,
    ...list.customerGroups.map((group) => group.name),
  ]
    .filter(Boolean)
    .join(" · ")
}
