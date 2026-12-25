import { renderTemplate } from "../../lib/template"
import type { OrderView } from "../orders"
import { documentLang, labelsFor } from "./labels"
import { shell } from "./render/helpers"
import { type ReturnLabelInput, returnLabelHtml } from "./render/returnLabel"
import { BUILT_IN_SOURCES } from "./templates/builtIn"
import { documentData } from "./templates/data"
import type { DocumentInput, DocumentResult, DocumentStore } from "./types"

const TITLES = {
  order_summary: "orderSummary",
  packing_slip: "packingSlip",
  delivery_note: "deliveryNote",
} as const

/** Windows/macOS-safe file name; the order number is generated, the sanitizer is defense in depth. */
function fileName(kind: string, number: string): string {
  const safe = (text: string) => text.replace(/[^\p{L}\p{N}._-]+/gu, "-")
  return `${safe(kind.replaceAll("_", "-"))}-${safe(number)}.html`
}

/** One complete standalone HTML document, regenerated from the order on every call. */
export function buildDocument(input: DocumentInput): DocumentResult {
  const { kind, template, order } = input
  const lang = documentLang(order.lang)
  const title = `${labelsFor(lang)[TITLES[kind]]} ${order.number}`
  const body = renderTemplate(template ?? BUILT_IN_SOURCES[kind], documentData(input))
  return { html: shell(lang, title, body), filename: fileName(kind, order.number) }
}

/** A document the shop wrote itself. */
export function buildOwnDocument(
  template: { name: string; html: string },
  input: Omit<DocumentInput, "kind" | "template">,
): DocumentResult {
  const { number, lang } = input.order
  const body = renderTemplate(template.html, documentData(input))
  return {
    html: shell(documentLang(lang), `${template.name} ${number}`, body),
    filename: fileName(template.name, number),
  }
}

/** Return label; generated on demand and not versioned (the `documents` table is per order kind). */
export function buildReturnLabel(
  ret: ReturnLabelInput,
  order: OrderView,
  channelName: string,
  store?: DocumentStore,
  timezone = "",
): DocumentResult {
  return {
    html: returnLabelHtml(ret, order, channelName, store, timezone),
    filename: fileName("return_label", ret.returnCode ?? ret.publicId),
  }
}
