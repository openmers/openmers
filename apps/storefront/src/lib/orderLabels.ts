// Readable labels for order, payment and shipment states; unknown values fall back to the raw string.
const ORDER_STATE_LABELS: Record<string, string> = {
  placed: "Placed",
  completed: "Completed",
  cancelled: "Cancelled",
}

const PAYMENT_STATUS_LABELS: Record<string, string> = {
  awaiting: "Awaiting payment",
  authorized: "Authorized",
  paid: "Paid",
  partially_refunded: "Partially refunded",
  refunded: "Refunded",
}

const FULFILLMENT_STATUS_LABELS: Record<string, string> = {
  unfulfilled: "Not shipped",
  partially_fulfilled: "Partially shipped",
  fulfilled: "Shipped",
  delivered: "Delivered",
  returned: "Returned",
}

// Single payment rows.
const PAYMENT_STATE_LABELS: Record<string, string> = {
  authorized: "Authorized",
  settled: "Paid",
  declined: "Declined",
  cancelled: "Cancelled",
}

// Single shipments.
const SHIPMENT_STATE_LABELS: Record<string, string> = {
  pending: "Preparing",
  shipped: "Shipped",
  delivered: "Delivered",
  cancelled: "Cancelled",
}

// An order the customer collects is never sent.
const PICKUP_LABELS: Record<string, string> = {
  unfulfilled: "Preparing",
  partially_fulfilled: "Partly ready for pickup",
  fulfilled: "Ready for pickup",
  shipped: "Ready for pickup",
  delivered: "Picked up",
}

function label(map: Record<string, string>, value: string): string {
  return (Object.hasOwn(map, value) && map[value]) || value
}

export const orderStateLabel = (state: string) => label(ORDER_STATE_LABELS, state)
/** Nothing is awaited any more once an unpaid order is cancelled. */
export const paymentStatusLabel = (status: string, orderState?: string) =>
  orderState === "cancelled" && status === "awaiting"
    ? "Not paid"
    : label(PAYMENT_STATUS_LABELS, status)
export const fulfillmentStatusLabel = (status: string, pickup = false) =>
  label(
    pickup ? { ...FULFILLMENT_STATUS_LABELS, ...PICKUP_LABELS } : FULFILLMENT_STATUS_LABELS,
    status,
  )
export const paymentStateLabel = (state: string) => label(PAYMENT_STATE_LABELS, state)
export const shipmentStateLabel = (state: string, pickup = false) =>
  label(pickup ? { ...SHIPMENT_STATE_LABELS, ...PICKUP_LABELS } : SHIPMENT_STATE_LABELS, state)
