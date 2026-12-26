import type { CartApproval, CartData, CartTotals } from "../../cart"
import { can } from "../../companies"
import type { OrderCompanyState } from "../reserve/orderCompany"

/** `needed`: an approver of the company has to agree first. `approved`: they did, to this order. */
export type ApprovalState = "none" | "needed" | "approved"

/** What the approver is asked about: the order without the fee of a payment method chosen later. */
export const approvalAmount = (totals: CartTotals) =>
  totals.gross - (totals.shipping.paymentFee ?? 0)

const key = (line: { variant: string; lineKey: string; quantity: number }) =>
  `${line.variant}:${line.lineKey}:${line.quantity}`

/** The answer holds for the same company and items, and up to the amount that was shown. */
function covers(approval: CartApproval, companyId: number, data: CartData, totals: CartTotals) {
  const asked = approval.lines.map(key).sort()
  const now = data.lines
    .map((line) =>
      key({ variant: line.variantPublicId, lineKey: line.lineKey, quantity: line.quantity }),
    )
    .sort()
  return (
    approval.decision?.approved === true &&
    approval.companyId === companyId &&
    approval.currency === totals.currency &&
    approvalAmount(totals) <= approval.total &&
    asked.join("\n") === now.join("\n")
  )
}

export function approvalState(
  company: { id: number; state: OrderCompanyState } | null,
  data: CartData,
  totals: CartTotals,
): ApprovalState {
  // An order the shop prepared was already agreed with the company.
  if (!company?.state || data.cart.draft) return "none"
  const { approval: rule, role } = company.state
  if (!rule || can(role, "approve")) return "none"
  // The limit says nothing about another currency, so such an order is asked about too.
  if (rule.currency === totals.currency && approvalAmount(totals) < rule.from) return "none"
  const { approval } = data.cart
  return approval && covers(approval, company.id, data, totals) ? "approved" : "needed"
}
