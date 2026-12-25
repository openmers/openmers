import MarkdownIt from "markdown-it"
import { renderTemplate } from "../../../lib/template"
import type { OrderView } from "../../orders"
import { fillVariables } from "../../pages/legal/variables/fill"
import type { ShopValues } from "../../pages/legal/variables/names"
import { documentLang, type Labels, labelsFor } from "../labels"
import { addressLines, escapeHtml, shell, storeAddressLines } from "../render/helpers"
import { headerSource, PRICED_LINES_SOURCE, SHIP_TO_SOURCE } from "../templates/builtIn"
import { documentData } from "../templates/data"
import type { DocumentStore } from "../types"
import { orderValues } from "./orderValues"

// Raw HTML in the Markdown never passes through.
const md = new MarkdownIt({ html: false, linkify: true })

export type AgreementInput = {
  order: OrderView
  channelName: string
  timezone: string
  store: DocumentStore & { contactEmail: string; legalName?: string }
  shop: ShopValues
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
  const values = orderValues(order, buyer, input.timezone)
  // Filled after rendering: what a buyer typed never counts as Markdown.
  const texts = input.texts.map((text) =>
    fillVariables(text.trimStart().startsWith("<") ? text : md.render(text), {
      lang: order.lang,
      shop: input.shop,
      order: values,
    }),
  )
  const data = documentData({ order, channelName, timezone: input.timezone })
  const body =
    renderTemplate(headerSource("salesAgreement"), data) +
    block(l.seller, [
      escapeHtml(store.legalName || channelName),
      storeAddressLines(store),
      escapeHtml(store.contactEmail),
    ]) +
    block(l.buyer, [escapeHtml(buyer.email), billing || shipping]) +
    (billing && billing !== shipping ? renderTemplate(SHIP_TO_SOURCE, data) : "") +
    renderTemplate(PRICED_LINES_SOURCE, data) +
    (order.paymentMethod ? block(l.payment, [escapeHtml(order.paymentMethod)]) : "") +
    texts.map((text) => `<section>${text}</section>`).join("<hr>")
  return shell(lang, `${l.salesAgreement} ${order.number}`, body, "dl{margin-bottom:24px}")
}
