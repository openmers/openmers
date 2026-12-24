import { render, screen } from "@testing-library/react"
import { expect, it } from "vitest"
import { FulfillmentBadge, PaymentBadge } from "./OrderBadges"

const awaiting = { state: "placed", paymentStatus: "awaiting" }

it.each([
  [{ ...awaiting }, "Awaiting", "warning"],
  [{ ...awaiting, paymentDueAt: 1 }, "Overdue", "destructive"],
  [{ ...awaiting, state: "cancelled" }, "Not paid", "secondary"],
  [{ state: "placed", paymentStatus: "paid" }, "Paid", "secondary"],
])("shows %o as %s", (order, label, tone) => {
  render(<PaymentBadge order={order} />)
  expect(screen.getByText(label)).toHaveAttribute("data-variant", tone)
})

it("marks an order that still has to ship", () => {
  render(<FulfillmentBadge status="unfulfilled" />)
  const badge = screen.getByText("Unfulfilled")
  expect(badge).toHaveAttribute("data-variant", "caution")
  expect(badge.querySelector("[data-progress=none]")).toBeInTheDocument()
})
