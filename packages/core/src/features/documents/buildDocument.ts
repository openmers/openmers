import type { OrderView } from "../orders"
import { deliveryNoteHtml } from "./render/deliveryNote"
import { orderSummaryHtml } from "./render/orderSummary"
import { packingSlipHtml } from "./render/packingSlip"
import { type ReturnLabelInput, returnLabelHtml } from "./render/returnLabel"
import type { DocumentInput, DocumentKind, DocumentResult, DocumentStore } from "./types"

const RENDERERS: Record<DocumentKind, (input: DocumentInput) => string> = {
  order_summary: ({ order, channelName, timezone, store }) =>
    orderSummaryHtml(order, channelName, timezone ?? "", store),
  packing_slip: ({ order, channelName, timezone, store, bins }) =>
    packingSlipHtml(order, channelName, timezone ?? "", store, bins),
  delivery_note: ({ order, channelName, timezone, store }) =>
    deliveryNoteHtml(order, channelName, timezone ?? "", store),
}

/** Windows/macOS-safe file name; the order number is generated, the sanitizer is defense in depth. */
function fileName(kind: string, number: string): string {
  const safe = number.replace(/[^A-Za-z0-9._-]+/g, "-")
  return `${kind.replaceAll("_", "-")}-${safe}.html`
}

/** One complete standalone HTML document, regenerated from the order on every call. */
export function buildDocument(input: DocumentInput): DocumentResult {
  return {
    html: RENDERERS[input.kind](input),
    filename: fileName(input.kind, input.order.number),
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
