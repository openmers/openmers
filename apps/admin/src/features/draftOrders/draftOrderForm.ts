import type { ContractClient, contract } from "@openmers/contract"
import { toMajorUnits, toMinorUnits, toScaledInteger } from "../prices/money"

type Drafts = ContractClient<typeof contract>["admin"]["draftOrders"]
export type DraftOrder = Awaited<ReturnType<Drafts["get"]>>
export type DraftOrderRow = Awaited<ReturnType<Drafts["list"]>>["items"][number]
export type DraftOrderInput = Parameters<Drafts["create"]>[0]

export const statusLabels: Record<DraftOrderRow["status"], string> = {
  open: "Draft",
  sent: "Link sent",
  paying: "Payment under way",
  ordered: "Ordered",
}

export const missingLabels: Record<NonNullable<DraftOrder["missing"]>, string> = {
  price: "Give every item a price.",
  address: "Add a delivery address, or let the customer enter it with the payment link.",
  shipping: "Choose a shipping method, or let the customer choose it with the payment link.",
  contact: "Choose a customer or enter an e-mail address.",
}

export type Line = {
  /** Variant id, or a made-up one for an item outside the catalog. */
  key: string
  variant: string | null
  name: string
  sku: string | null
  physical: boolean
  quantity: string
  /** Major units; empty takes the shop's price. */
  price: string
}

export type Values = {
  customer: { id: string; email: string } | null
  email: string
  lines: Line[]
  discountKind: "none" | "percent" | "amount"
  discountValue: string
  discountName: string
  shippingMethod: string
  shippingAmount: string
  note: string
}

export const NO_METHOD = "none"

export const emptyValues: Values = {
  customer: null,
  email: "",
  lines: [],
  discountKind: "none",
  discountValue: "",
  discountName: "",
  shippingMethod: NO_METHOD,
  shippingAmount: "",
  note: "",
}

export function valuesOf(draft: DraftOrder): Values {
  const { discount, currency } = draft
  return {
    customer: draft.customer && { id: draft.customer.id, email: draft.customer.name },
    email: draft.email ?? "",
    lines: draft.lines.map((line, index) => ({
      key: line.variant ?? `item-${index}`,
      variant: line.variant,
      name: line.name,
      sku: line.sku,
      physical: line.physical,
      quantity: String(line.quantity),
      price: line.unitPrice === null ? "" : toMajorUnits(line.unitPrice, currency),
    })),
    discountKind: discount?.kind ?? "none",
    discountValue: !discount
      ? ""
      : discount.kind === "percent"
        ? String(discount.value / 100)
        : toMajorUnits(discount.value, currency),
    discountName: discount?.name ?? "",
    shippingMethod: draft.shippingMethod ?? NO_METHOD,
    shippingAmount:
      draft.shippingAmount === null ? "" : toMajorUnits(draft.shippingAmount, currency),
    note: draft.note ?? "",
  }
}

const QUANTITY = /^[1-9]\d{0,3}$/

/** What the API takes, or `null` while something typed cannot be read. */
export function toInput(values: Values, currency: string): DraftOrderInput | null {
  const lines: DraftOrderInput["lines"] = []
  for (const line of values.lines) {
    const price = line.price.trim()
    const unitPrice = price === "" ? undefined : toMinorUnits(price, currency)
    if (!QUANTITY.test(line.quantity.trim()) || unitPrice === null) return null
    if (line.variant === null && (unitPrice === undefined || !line.name.trim())) return null
    lines.push({
      ...(line.variant
        ? { variant: line.variant }
        : { name: line.name.trim(), physical: line.physical }),
      quantity: Number(line.quantity),
      ...(unitPrice === undefined ? {} : { unitPrice }),
    })
  }
  if (lines.length === 0) return null
  let discount: DraftOrderInput["discount"] = null
  if (values.discountKind !== "none") {
    const value =
      values.discountKind === "percent"
        ? toScaledInteger(values.discountValue, 2)
        : toMinorUnits(values.discountValue, currency)
    if (value === null || (values.discountKind === "percent" && value > 10_000)) return null
    discount = { kind: values.discountKind, value, name: values.discountName.trim() || null }
  }
  const method = values.shippingMethod === NO_METHOD ? null : values.shippingMethod
  const fee = values.shippingAmount.trim()
  const shippingAmount = method === null || fee === "" ? null : toMinorUnits(fee, currency)
  if (method !== null && fee !== "" && shippingAmount === null) return null
  return {
    customer: values.customer?.id ?? null,
    email: values.email.trim() || null,
    lines,
    discount,
    shippingMethod: method,
    shippingAmount,
    note: values.note.trim() || null,
  }
}
