import { m } from "../paraglide/messages.js"

// Readable labels for order, payment, fulfillment, shipment, return, customer, outbox and page states.
// One map is enough: a code shared by several sets (e.g. "cancelled") reads the same everywhere.
const LABELS: Record<string, string> = {
  placed: m.state_placed(),
  to_ship: m.to_ship_2(),
  on_hold: m.on_hold(),
  overdue: m.overdue(),
  completed: m.completed(),
  cancelled: m.cancelled(),
  not_paid: m.not_paid(),
  awaiting: m.awaiting(),
  authorized: m.authorized(),
  paid: m.paid(),
  partially_refunded: m.partially_refunded(),
  refunded: m.refunded(),
  settled: m.settled(),
  declined: m.declined(),
  unfulfilled: m.unfulfilled(),
  partially_fulfilled: m.partially_fulfilled(),
  fulfilled: m.fulfilled(),
  delivered: m.delivered(),
  returned: m.returned(),
  pending: m.pending(),
  shipped: m.shipped(),
  ready: m.ready_for_pickup(),
  picked_up: m.picked_up(),
  requested: m.requested(),
  approved: m.approved(),
  received: m.received(),
  rejected: m.rejected(),
  active: m.active(),
  disabled: m.disabled(),
  anonymized: m.anonymized(),
  sending: m.sending(),
  sent: m.sent(),
  failed: m.failed_2(),
  dead: m.dead(),
  draft: m.draft(),
  published: m.published(),
  queued: m.state_queued(),
  building: m.state_building(),
  running: m.state_running(),
  applied: m.state_applied(),
  discarded: m.state_discarded(),
  captured: m.state_captured(),
  released: m.state_released(),
  done: m.done(),
  expired: m.expired(),
  archived: m.archived(),
  flagged: m.flagged(),
  spam: m.spam(),
  unknown: m.unknown(),
  open: m.state_open(),
  base: m.base(),
  sale: m.sale(),
  contract: m.contract(),
}

/** Display text for a state code; unknown codes fall back to the raw value. */
export function statusLabel(code: string): string {
  return (Object.hasOwn(LABELS, code) && LABELS[code]) || code
}

const RETURN_KINDS: Record<string, string> = {
  withdrawal: m.withdrawal(),
  other: m.return_2(),
}

/** Display text for a return kind; unknown kinds fall back to the raw value. */
export function returnKindLabel(kind: string): string {
  return (Object.hasOwn(RETURN_KINDS, kind) && RETURN_KINDS[kind]) || kind
}

/** Payment state of an order; nothing is awaited any more once an unpaid order is cancelled. */
export function orderPaymentState(order: {
  state: string
  paymentStatus: string
  paymentDueAt?: number | null
}): string {
  if (order.paymentStatus !== "awaiting") return order.paymentStatus
  if (order.state === "cancelled") return "not_paid"
  return order.paymentDueAt != null && order.paymentDueAt < Date.now() ? "overdue" : "awaiting"
}
