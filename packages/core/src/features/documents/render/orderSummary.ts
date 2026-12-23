import type { OrderView } from "../../orders"
import { type DocumentLang, documentLang, type Labels, labelsFor } from "../labels"
import type { DocumentStore } from "../types"
import { escapeHtml, header, money, personalizationLines, shell, shipToBlock } from "./helpers"

function lineRows(order: OrderView, price: (minor: number) => string): string {
  return order.lines
    .map((line) => {
      const total = line.unitPriceGross * line.quantity
      return (
        `<tr><td>${escapeHtml(line.name)}` +
        `${personalizationLines(line.personalization)}</td>` +
        `<td>${line.sku ? escapeHtml(line.sku) : ""}</td>` +
        `<td class="num">${line.quantity}</td>` +
        `<td class="num">${price(line.unitPriceGross)}</td>` +
        `<td class="num">${price(total)}</td></tr>`
      )
    })
    .join("")
}

function totals(order: OrderView, l: Labels, price: (minor: number) => string): string {
  const row = (label: string, value: string) => `<dt>${escapeHtml(label)}</dt><dd>${value}</dd>`
  return (
    `<dl>` +
    row(l.discount, price(order.discountTotal)) +
    row(l.shipping, price(order.shippingTotal - order.paymentFee)) +
    (order.paymentFee > 0 ? row(l.paymentFee, price(order.paymentFee)) : "") +
    (order.tip > 0 ? row(l.tip, price(order.tip)) : "") +
    row(l.tax, price(order.taxTotal)) +
    `<dt><strong>${escapeHtml(l.total)}</strong></dt><dd><strong>${price(order.totalGross)}</strong></dd>` +
    `</dl>`
  )
}

/** Order summary: priced lines plus the order totals. */
export function orderSummaryHtml(
  order: OrderView,
  channelName: string,
  timeZone: string,
  store?: DocumentStore,
): string {
  const lang = documentLang(order.lang)
  const l = labelsFor(lang)
  const body =
    header(l.orderSummary, order, channelName, l, timeZone, store) +
    shipToBlock(order, l) +
    pricedLines(order, l, lang)
  return shell(lang, `${l.orderSummary} ${order.number}`, body)
}

/** What was bought and what it cost: the lines, then the totals. */
export function pricedLines(order: OrderView, l: Labels, lang: DocumentLang): string {
  const price = money(lang, order.currency)
  return (
    `<table><thead><tr>` +
    `<th>${escapeHtml(l.item)}</th><th>${escapeHtml(l.sku)}</th>` +
    `<th class="num">${escapeHtml(l.qty)}</th>` +
    `<th class="num">${escapeHtml(l.unitPrice)}</th>` +
    `<th class="num">${escapeHtml(l.lineTotal)}</th>` +
    `</tr></thead><tbody>${lineRows(order, price)}</tbody></table>` +
    totals(order, l, price)
  )
}
