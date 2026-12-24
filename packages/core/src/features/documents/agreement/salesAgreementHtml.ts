import MarkdownIt from "markdown-it"
import type { OrderView } from "../../orders"
import { documentLang, type Labels, labelsFor } from "../labels"
import {
  addressLines,
  escapeHtml,
  header,
  shell,
  shipToBlock,
  storeAddressLines,
} from "../render/helpers"
import { pricedLines } from "../render/orderSummary"
import type { DocumentStore } from "../types"

// Raw HTML in the Markdown never passes through.
const md = new MarkdownIt({ html: false, linkify: true })

export type AgreementInput = {
  order: OrderView
  channelName: string
  timezone: string
  store: DocumentStore & { contactEmail: string }
  buyer: { email: string; billingAddress: Record<string, unknown> | null }
  /** The legal pages as accepted: Markdown, or HTML that was sanitized when it was saved. */
  texts: string[]
}

const block = (title: string, lines: string[]) =>
  `<section class="address"><h2>${escapeHtml(title)}</h2>${lines.filter(Boolean).join("<br>")}</section>`

/** Parties, goods and price of this order, then the shop's own agreement text. */
export function salesAgreementHtml(input: AgreementInput): string {
  const { order, channelName, store, buyer } = input
  const lang = documentLang(order.lang)
  const l: Labels = labelsFor(lang)
  const billing = addressLines(buyer.billingAddress, lang)
  const shipping = addressLines(order.shippingAddress, lang)
  const texts = input.texts.map((text) =>
    text.trimStart().startsWith("<") ? text : md.render(text),
  )
  const body =
    header(l.salesAgreement, order, channelName, l, input.timezone) +
    block(l.seller, [
      escapeHtml(channelName),
      storeAddressLines(store),
      escapeHtml(store.contactEmail),
    ]) +
    block(l.buyer, [escapeHtml(buyer.email), billing || shipping]) +
    (billing && billing !== shipping ? shipToBlock(order, l) : "") +
    pricedLines(order, l, lang) +
    (order.paymentMethod ? block(l.payment, [escapeHtml(order.paymentMethod)]) : "") +
    texts.map((text) => `<section>${text}</section>`).join("<hr>")
  return shell(lang, `${l.salesAgreement} ${order.number}`, body, "dl{margin-bottom:24px}")
}
