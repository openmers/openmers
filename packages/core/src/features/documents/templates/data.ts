import { addressTextLines } from "../../../lib/address"
import type { OrderView } from "../../orders"
import { documentLang, labelsFor } from "../labels"
import { isoDate, money } from "../render/helpers"
import type { DocumentInput } from "../types"

const asLines = (lines: string[]) =>
  lines.map((line) => ({ line: line.trim() })).filter(({ line }) => line.length > 0)

export function personalizationRows(value: Record<string, unknown> | null) {
  return Object.entries(value ?? {})
    .filter(([, field]) => field !== null && field !== undefined && field !== "")
    .map(([label, field]) => ({
      label,
      value: typeof field === "object" ? JSON.stringify(field) : String(field),
    }))
}

/** What to pick for a set: the pieces of the whole line, so nobody multiplies by hand. */
export const contentRows = (contents: OrderView["lines"][number]["contents"], quantity: number) =>
  contents.map(({ name, sku, quantity: each }) => ({ name, sku, quantity: each * quantity }))

/**
 * What a template can print. Amounts and dates are formatted here, because the template language has
 * no formatting of its own.
 */
export function documentData(input: Omit<DocumentInput, "kind" | "template">) {
  const { order, channelName, timezone = "", store, bins } = input
  const lang = documentLang(order.lang)
  const price = money(lang, order.currency)
  return {
    /** The document's own words, in the language of the order. */
    label: labelsFor(lang),
    shop: {
      name: channelName,
      logo: store?.logoUrl ?? "",
      address: asLines((store?.address ?? "").split(/\r?\n/)),
    },
    order: {
      number: order.number,
      date: isoDate(order.placedAt, timezone),
      company: order.company?.name ?? "",
      pickup: order.pickup ?? "",
      paymentMethod: order.paymentMethod ?? "",
      tags: order.tags.map((tag) => ({ tag })),
    },
    shipTo: asLines(addressTextLines(order.shippingAddress)),
    // the column is there only for a shop that names its shelves
    hasShelves: (bins?.size ?? 0) > 0,
    lines: order.lines.map((line) => ({
      name: line.name,
      sku: line.sku ?? "",
      shelf: bins?.get(line.publicId) ?? "",
      quantity: line.quantity,
      unitPrice: price(line.unitPriceGross),
      total: price(line.unitPriceGross * line.quantity),
      personalization: personalizationRows(line.personalization),
      contents: contentRows(line.contents, line.quantity),
    })),
    discount: price(order.discountTotal),
    shipping: price(order.shippingTotal - order.paymentFee),
    paymentFee: order.paymentFee > 0 ? price(order.paymentFee) : "",
    tip: order.tip > 0 ? price(order.tip) : "",
    tax: price(order.taxTotal),
    total: price(order.totalGross),
  }
}
