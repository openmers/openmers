import type { ContractClient, contract } from "@openmers/contract"
import { toMajorUnits, toMinorUnits } from "../prices/money"

type Orders = ContractClient<typeof contract>["admin"]["stockOrders"]
export type StockOrder = Awaited<ReturnType<Orders["get"]>>
export type StockOrderRow = Awaited<ReturnType<Orders["list"]>>["items"][number]
export type StockOrderKind = StockOrder["kind"]

/** Words of the two kinds; everything else on the screens is shared. */
export const words = {
  transfer: {
    title: "Transfers",
    one: "transfer",
    path: "/stock/transfers",
    from: "From",
    about: "Goods moving from one of your locations to another.",
    open: "In transit",
    send: "Send",
    sent: "Transfer sent",
    sendHint: "The units leave the source location now.",
  },
  purchase: {
    title: "Purchase orders",
    one: "purchase order",
    path: "/stock/purchases",
    from: "Supplier",
    about: "Goods ordered from your suppliers.",
    open: "Ordered",
    send: "Mark as ordered",
    sent: "Marked as ordered",
    sendHint: "Send the order to your supplier yourself, e.g. by e-mail.",
  },
} as const

export function statusLabel(
  kind: StockOrderKind,
  order: { status: StockOrder["status"]; done?: number },
): string {
  if (order.status === "open") return order.done ? "Partly received" : words[kind].open
  return { draft: "Draft", closed: "Received", cancelled: "Cancelled" }[order.status]
}

export type Line = {
  variantPublicId: string
  name: string
  sku: string
  quantity: string
  /** Major units; empty when unknown. */
  cost: string
}

export const linesOf = (order: StockOrder): Line[] =>
  order.items.map((item) => ({
    variantPublicId: item.variantId,
    name: item.productName,
    sku: item.sku,
    quantity: String(item.quantity),
    cost:
      item.unitCost === null || !order.currency ? "" : toMajorUnits(item.unitCost, order.currency),
  }))

const QUANTITY = /^[1-9]\d{0,8}$/

/** Lines as the API takes them, or `null` while one of them cannot be read. */
export function toItems(lines: readonly Line[], currency: string | null) {
  if (lines.length === 0) return null
  const items = []
  for (const line of lines) {
    const cost = line.cost.trim()
    const unitCost = cost === "" || !currency ? undefined : toMinorUnits(cost, currency)
    if (!QUANTITY.test(line.quantity.trim()) || unitCost === null) return null
    items.push({
      variantPublicId: line.variantPublicId,
      quantity: Number(line.quantity),
      ...(unitCost === undefined ? {} : { unitCost }),
    })
  }
  return items
}

export type Details = {
  reference: string
  carrier: string
  trackingNumber: string
  expected: string
  note: string
}

export const emptyDetails: Details = {
  reference: "",
  carrier: "",
  trackingNumber: "",
  expected: "",
  note: "",
}

/** The day of a stored date, for a date input. */
const day = (at: number | null) => (at === null ? "" : new Date(at).toISOString().slice(0, 10))

export const detailsOf = (order: StockOrder): Details => ({
  reference: order.reference ?? "",
  carrier: order.carrier ?? "",
  trackingNumber: order.trackingNumber ?? "",
  expected: day(order.expectedAt),
  note: order.note ?? "",
})

export const toDetails = (values: Details) => ({
  reference: values.reference.trim() || null,
  carrier: values.carrier.trim() || null,
  trackingNumber: values.trackingNumber.trim() || null,
  expectedAt: values.expected ? Date.parse(values.expected) : null,
  note: values.note.trim() || null,
})

/** Units a line still waits for. */
export const missing = (item: StockOrder["items"][number]) =>
  item.quantity - item.received - item.rejected
