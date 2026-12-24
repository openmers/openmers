import { Badge } from "@openmers/ui"
import type { ComponentProps } from "react"
import { orderPaymentLabel, statusLabel } from "../lib/statusLabel"

type Look = Pick<ComponentProps<typeof Badge>, "color" | "progress">

// Done states stay quiet; what still needs work carries a colour and an open mark.
const DONE: Look = { progress: "complete" }
const UNDONE: Look = { progress: "none" }
const WAITING: Look = { color: "orange", progress: "none" }

const PAYMENT: Record<string, Look> = {
  Awaiting: WAITING,
  Overdue: { color: "red", progress: "none" },
  "Not paid": UNDONE,
  authorized: { color: "yellow", progress: "partial" },
  paid: DONE,
  settled: DONE,
  partially_refunded: { progress: "partial" },
  refunded: UNDONE,
  declined: { color: "red" },
}

const FULFILLMENT: Record<string, Look> = {
  on_hold: WAITING,
  unfulfilled: { color: "yellow", progress: "none" },
  partially_fulfilled: { color: "yellow", progress: "partial" },
  pending: { color: "yellow", progress: "none" },
  ready: { color: "blue", progress: "partial" },
  shipped: DONE,
  picked_up: DONE,
  fulfilled: DONE,
  delivered: DONE,
  returned: UNDONE,
  cancelled: UNDONE,
}

export function PaymentBadge({ order }: { order: Parameters<typeof orderPaymentLabel>[0] }) {
  const label = orderPaymentLabel(order)
  return <Badge {...(PAYMENT[label] ?? PAYMENT[order.paymentStatus])}>{label}</Badge>
}

/** An order's shipping status or one parcel's state; `label` replaces the usual wording. */
export function FulfillmentBadge({ status, label }: { status: string; label?: string }) {
  return <Badge {...FULFILLMENT[status]}>{label ?? statusLabel(status)}</Badge>
}
