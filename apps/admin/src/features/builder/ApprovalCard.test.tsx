import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { ApprovalCard } from "./ApprovalCard"

const call = {
  messageSeq: 2,
  callId: "call_1_0",
  name: "payments_refund",
  input: JSON.stringify({
    id: "pay_1",
    amount: 600,
    currency: "USD",
    idempotencyKey: "refund-key-1",
  }),
  status: "pending_approval",
  resultSummary: null,
  risk: "money" as const,
  parsedInput: { id: "pay_1", amount: 600, currency: "USD", idempotencyKey: "refund-key-1" },
}

describe("approval card", () => {
  it("names the record and shows the amount in its currency", () => {
    const parsedInput = { id: "pay_1", amount: 5000 }
    const named = { ...call, parsedInput, subject: "2026-000005", currency: "TRY" }
    render(<ApprovalCard call={named} onApprove={vi.fn()} onReject={vi.fn()} />)
    expect(screen.getByText("2026-000005")).toBeInTheDocument()
    expect(screen.getByText(/50\.00/)).toBeInTheDocument()
  })

  it("shows price changes by product, in real money", () => {
    const parsedInput = { priceListPublicId: "pl_1", items: [{}, {}, {}] }
    const prices = [
      { name: "Mug", minQty: 1, before: 2500, amount: 3000, compareAtAmount: null },
      { name: "Shirt, Red", minQty: 10, before: null, amount: 1050, compareAtAmount: 2000 },
    ]
    const set = { ...call, name: "prices_set", parsedInput, subject: "Main", currency: "USD" }
    render(<ApprovalCard call={{ ...set, prices }} onApprove={vi.fn()} onReject={vi.fn()} />)
    expect(screen.getByText("$25.00")).toBeInTheDocument()
    expect(screen.getByText("$30.00")).toBeInTheDocument()
    expect(screen.getByText("Shirt, Red (10+)")).toBeInTheDocument()
    expect(screen.getByText("And 1 more")).toBeInTheDocument()
    expect(screen.queryByText("pl_1")).not.toBeInTheDocument()
  })

  it("renders the input fields and reports approve or reject", async () => {
    const onApprove = vi.fn()
    const onReject = vi.fn()
    const user = userEvent.setup()
    render(<ApprovalCard call={call} onApprove={onApprove} onReject={onReject} />)

    expect(screen.getByText("payments_refund")).toBeInTheDocument()
    expect(screen.getByText("money")).toBeInTheDocument()
    expect(screen.getByText("$6.00")).toBeInTheDocument()
    expect(screen.getByText("pay_1")).toBeInTheDocument()
    expect(screen.getByText("refund-key-1")).toBeInTheDocument()
    expect(screen.getByText("This cannot be undone.")).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: /approve/i }))
    await user.click(screen.getByRole("button", { name: /reject/i }))
    expect(onApprove).toHaveBeenCalledWith("call_1_0")
    expect(onReject).toHaveBeenCalledWith("call_1_0")
  })
})
