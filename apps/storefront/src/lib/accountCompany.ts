import { m } from "../paraglide/messages.js"
import { paymentTermsText } from "./accountOrders"
import type { ShopClient } from "./api"
import { ownValue } from "./ownValue"

// Presentation model, form parsing and redirect messages for the JS-free company application page.

type CompanyItem = NonNullable<
  Awaited<ReturnType<ShopClient["account"]["company"]["get"]>>["company"]
>

export const TAX_ID_MAX_LENGTH = 32
export const TAX_ID_TYPE_MIN_LENGTH = 2
export const TAX_ID_TYPE_MAX_LENGTH = 16

export function taxIdHint(): string {
  return m.at_most_characters({ count: TAX_ID_MAX_LENGTH })
}

export function taxIdTypeHint(): string {
  return m.to_characters({
    min: TAX_ID_TYPE_MIN_LENGTH,
    max: TAX_ID_TYPE_MAX_LENGTH,
  })
}

export type CompanyApplyInput = { name: string; taxId: string; taxIdType: string }
export type CompanyFormModel = { name: string; taxId: string; taxIdType: string }

function field(formData: FormData, name: string): string {
  const value = formData.get(name)
  return typeof value === "string" ? value.trim() : ""
}

export function emptyCompanyForm(): CompanyFormModel {
  return { name: "", taxId: "", taxIdType: "" }
}

export function parseCompanyForm(
  formData: FormData,
): { ok: true; input: CompanyApplyInput } | { ok: false; error: "invalid" } {
  const name = field(formData, "name")
  const taxId = field(formData, "taxId")
  const taxIdType = field(formData, "taxIdType")
  if (
    name.length === 0 ||
    name.length > 200 ||
    taxId.length === 0 ||
    taxId.length > TAX_ID_MAX_LENGTH ||
    taxIdType.length < TAX_ID_TYPE_MIN_LENGTH ||
    taxIdType.length > TAX_ID_TYPE_MAX_LENGTH
  ) {
    return { ok: false, error: "invalid" }
  }
  return { ok: true, input: { name, taxId, taxIdType } }
}

const STATUS_LABELS: Record<string, string> = {
  pending: "Pending review",
  approved: "Approved",
  suspended: "Not approved",
}

const ROLE_LABELS: Record<string, string> = {
  admin: "Admin",
  buyer: "Buyer",
  approver: "Approver",
  viewer: "Viewer",
}

export type CompanyMembershipModel = {
  id: string
  name: string
  status: string
  statusLabel: string
  role: string
  roleLabel: string
  /** "Net N days" when the company has payment terms; otherwise null. */
  paymentTermsText: string | null
  priceListName: string | null
}

export function toCompanyMembershipModel(company: CompanyItem): CompanyMembershipModel {
  return {
    id: company.id,
    name: company.name,
    status: company.status,
    statusLabel: ownValue(STATUS_LABELS, company.status) ?? company.status,
    role: company.role,
    roleLabel: ownValue(ROLE_LABELS, company.role) ?? company.role,
    paymentTermsText: paymentTermsText(company.paymentTermsDays),
    priceListName: company.priceListName,
  }
}

const STATUS_MESSAGES: Record<string, string> = {
  applied: "Your company application was submitted for review.",
  approval_sent: "Your order waits for approval. You get an e-mail with the answer.",
  approval_approved: "You approved the order. The buyer can place it now.",
  approval_rejected: "You refused the order. The buyer gets an e-mail.",
}

const ERROR_MESSAGES: Record<string, string> = {
  invalid: "Check the company fields and try again.",
  already_member: "This account already belongs to a company.",
  unverified: "Verify your email address before applying.",
  approval_gone: "That order no longer waits for an answer.",
  rate_limited: "Too many attempts. Wait a moment and try again.",
  request_failed: "Something went wrong. Please try again in a moment.",
}

export function companyStatusMessage(code: string | null): string | null {
  if (!code) return null
  return ownValue(STATUS_MESSAGES, code) ?? null
}

export function companyErrorMessage(code: string | null): string | null {
  if (!code) return null
  return ownValue(ERROR_MESSAGES, code) ?? ERROR_MESSAGES.request_failed ?? null
}
