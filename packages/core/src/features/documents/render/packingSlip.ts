import type { OrderView } from "../../orders"
import { documentLang, labelsFor } from "../labels"
import type { DocumentStore } from "../types"
import {
  contentLines,
  escapeHtml,
  header,
  personalizationLines,
  shell,
  shipToBlock,
} from "./helpers"

/** Packing slip: quantities only, never a price column (it is not a waybill either). */
export function packingSlipHtml(
  order: OrderView,
  channelName: string,
  timeZone: string,
  store?: DocumentStore,
): string {
  const lang = documentLang(order.lang)
  const l = labelsFor(lang)
  const rows = order.lines
    .map(
      (line) =>
        `<tr><td>${escapeHtml(line.name)}${personalizationLines(line.personalization)}${contentLines(line)}</td>` +
        `<td>${line.sku ? escapeHtml(line.sku) : ""}</td>` +
        `<td class="num">${line.quantity}</td></tr>`,
    )
    .join("")
  const body =
    header(l.packingSlip, order, channelName, l, timeZone, store) +
    shipToBlock(order, l) +
    `<table><thead><tr>` +
    `<th>${escapeHtml(l.item)}</th><th>${escapeHtml(l.sku)}</th>` +
    `<th class="num">${escapeHtml(l.qty)}</th>` +
    `</tr></thead><tbody>${rows}</tbody></table>`
  return shell(lang, `${l.packingSlip} ${order.number}`, body)
}
