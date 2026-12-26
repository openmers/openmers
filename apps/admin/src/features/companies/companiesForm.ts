import { m } from "../../paraglide/messages.js"
import type { CompanyAddress } from "./companyAddressesForm"

export const companyStatuses = ["pending", "approved", "suspended"] as const
export type CompanyStatus = (typeof companyStatuses)[number]

export const companyRoles = ["admin", "buyer", "approver", "viewer"] as const
export type CompanyRole = (typeof companyRoles)[number]

export const companyStatusLabel: Record<CompanyStatus, string> = {
  pending: m.pending(),
  approved: m.approved(),
  suspended: m.suspended(),
}

export const companyStatusColor: Record<CompanyStatus, "green" | "orange" | "red"> = {
  pending: "orange",
  approved: "green",
  suspended: "red",
}

export const companyRoleLabel: Record<CompanyRole, string> = {
  admin: m.admin(),
  buyer: m.buyer(),
  approver: m.approver(),
  viewer: m.viewer(),
}

export type CompanyListItem = {
  id: string
  name: string
  taxId: string | null
  taxIdType: string | null
  status: CompanyStatus
  paymentTermsDays: number | null
  priceListId: string | null
  version: number
  createdAt: number
  updatedAt: number
}

export type CompanyMember = {
  id: string
  customerId: string
  email: string
  firstName: string | null
  lastName: string | null
  role: CompanyRole
  createdAt: number
  updatedAt: number
}

export type CreditLimit = { amount: number; currency: string }

export type CompanyRow = CompanyListItem & {
  contact: { email: string; name: string | null } | null
  orderCount: number
  sales: { currency: string; amount: number }[]
}

export type CompanyDetail = CompanyListItem & {
  creditLimit: CreditLimit | null
  /** Buyers' orders of this amount or more wait for an approver. */
  approvalLimit: CreditLimit | null
  /** What the company owes now on orders paid later, per currency. */
  owed: CreditLimit[]
  members: CompanyMember[]
  addresses: CompanyAddress[]
}

export type CompanyFormValues = {
  name: string
  taxId: string
  taxIdType: string
  paymentTermsDays: string
  /** Minor units of the limit's currency; empty = no limit. */
  creditLimit: string
  /** Minor units; empty = orders need no approval, 0 = every order does. */
  approvalLimit: string
  priceListId: string
  status: CompanyStatus
}
export type CompanyField = keyof CompanyFormValues
export type FieldErrors = Partial<Record<CompanyField | "form", string>>

export const emptyCompany: CompanyFormValues = {
  name: "",
  taxId: "",
  taxIdType: "",
  paymentTermsDays: "",
  creditLimit: "",
  approvalLimit: "",
  priceListId: "",
  status: "pending",
}

export type CompanyCreateInput = {
  name: string
  taxId?: string
  taxIdType?: string
  paymentTermsDays?: number
  priceListId?: string
  status?: CompanyStatus
}

export type CompanyUpdatePatch = {
  name?: string
  taxId?: string | null
  taxIdType?: string | null
  paymentTermsDays?: number | null
  creditLimit?: CreditLimit | null
  approvalLimit?: CreditLimit | null
  priceListId?: string | null
  status?: CompanyStatus
}

export type CompanyUpdateInput = {
  id: string
  version: number
  patch: CompanyUpdatePatch
}

/** Company row → editable form values; nulls stay empty rather than a placeholder string. */
export function toCompanyValues(company: CompanyDetail): CompanyFormValues {
  return {
    name: company.name,
    taxId: company.taxId ?? "",
    taxIdType: company.taxIdType ?? "",
    paymentTermsDays: company.paymentTermsDays === null ? "" : String(company.paymentTermsDays),
    creditLimit: company.creditLimit ? String(company.creditLimit.amount) : "",
    approvalLimit: company.approvalLimit ? String(company.approvalLimit.amount) : "",
    priceListId: company.priceListId ?? "",
    status: company.status,
  }
}

const trimmed = (value: string | undefined) => (value ?? "").trim()
const orUndefined = (value: string) => (trimmed(value) === "" ? undefined : trimmed(value))
const orNull = (value: string) => (trimmed(value) === "" ? null : trimmed(value))

function parsePaymentTerms(raw: string): number | null {
  const text = trimmed(raw)
  if (text === "") return null
  const parsed = Number(text)
  return Number.isInteger(parsed) ? parsed : Number.NaN
}

/** Mirrors the contract rules locally; the API still validates the same values. */
function validateValues(values: CompanyFormValues, errors: FieldErrors) {
  const name = trimmed(values.name)
  if (name === "") errors.name = m.name_is_required()
  else if (name.length > 200) errors.name = m.name_must_be_at_most_200_characters()

  const taxId = trimmed(values.taxId)
  if (taxId !== "" && taxId.length > 32) {
    errors.taxId = m.tax_id_must_be_at_most_32_characters()
  }

  const taxIdType = trimmed(values.taxIdType)
  if (taxIdType !== "" && taxIdType.length < 2) {
    errors.taxIdType = m.tax_id_type_must_be_at_least_2()
  } else if (taxIdType.length > 16) {
    errors.taxIdType = m.tax_id_type_must_be_at_most_16()
  }

  const terms = parsePaymentTerms(values.paymentTermsDays)
  if (Number.isNaN(terms)) {
    errors.paymentTermsDays = m.enter_a_whole_number_of_days()
  } else if (terms !== null && (terms < 0 || terms > 3650)) {
    errors.paymentTermsDays = m.payment_terms_must_be_between_0_and_3650()
  }
  if (!/^\d*$/.test(values.creditLimit)) errors.creditLimit = m.enter_an_amount_of_0_or_more()
  if (!/^\d*$/.test(values.approvalLimit)) errors.approvalLimit = m.enter_an_amount_of_0_or_more()
}

/** Builds a create payload; empty optional fields are omitted so the API applies its defaults. */
export function buildCompanyCreate(values: CompanyFormValues): {
  input: CompanyCreateInput
  errors: FieldErrors
} {
  const errors: FieldErrors = {}
  validateValues(values, errors)
  const terms = parsePaymentTerms(values.paymentTermsDays)
  const input: CompanyCreateInput = {
    name: trimmed(values.name),
    taxId: orUndefined(values.taxId),
    taxIdType: orUndefined(values.taxIdType),
    paymentTermsDays: Number.isNaN(terms) ? undefined : (terms ?? undefined),
    priceListId: orUndefined(values.priceListId),
    status: values.status,
  }
  return { input, errors }
}

export function limitOf(amount: string, currency: string): CreditLimit | null {
  return amount === "" ? null : { amount: Number(amount), currency }
}

/** Builds an update payload from the version the user loaded, so the API can reject stale saves. */
export function buildCompanyUpdate(
  base: CompanyListItem,
  values: CompanyFormValues,
  /** Currency of each limit; without one the limit is left as it is. */
  currencies: { credit?: string | null; approval?: string | null } = {},
): { input: CompanyUpdateInput; errors: FieldErrors } {
  const errors: FieldErrors = {}
  validateValues(values, errors)
  const terms = parsePaymentTerms(values.paymentTermsDays)
  const input: CompanyUpdateInput = {
    id: base.id,
    version: base.version,
    patch: {
      name: trimmed(values.name),
      taxId: orNull(values.taxId),
      taxIdType: orNull(values.taxIdType),
      paymentTermsDays: Number.isNaN(terms) ? null : terms,
      ...(currencies.credit ? { creditLimit: limitOf(values.creditLimit, currencies.credit) } : {}),
      ...(currencies.approval
        ? { approvalLimit: limitOf(values.approvalLimit, currencies.approval) }
        : {}),
      priceListId: orNull(values.priceListId),
      status: values.status,
    },
  }
  return { input, errors }
}
