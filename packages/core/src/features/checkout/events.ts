import { defineEvent } from "../../events"

/** `checkout` emits this name when a reservation settles (`settle.ts`). */
export const ORDER_PLACED = defineEvent<
  "order.placed",
  { order: string; reservation: string; late: boolean }
>("order.placed")

/** A buyer asked their company to approve an order. */
export const APPROVAL_REQUESTED = defineEvent<"company.approval_requested", { cart: string }>(
  "company.approval_requested",
)
/** An approver of the company answered. */
export const APPROVAL_DECIDED = defineEvent<"company.approval_decided", { cart: string }>(
  "company.approval_decided",
)

export const checkoutEvents = [ORDER_PLACED, APPROVAL_REQUESTED, APPROVAL_DECIDED] as const
