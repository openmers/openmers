import type { CompanyAddress } from "./companyAddressesForm"

export const companyStatuses = ["pending", "approved", "suspended"] as const
export type CompanyStatus = (typeof companyStatuses)[number]

export const companyRoles = ["admin", "buyer", "approver", "viewer"] as const
export type CompanyRole = (typeof companyRoles)[number]

export const companyStatusLabel: Record<CompanyStatus, string> = {
  pending: "Pending",
  approved: "Approved",
  suspended: "Suspended",
}

export const companyStatusColor: Record<CompanyStatus, "green" | "orange" | "red"> = {
  pending: "orange",
  approved: "green",
  suspended: "red",
}

export const companyRoleLabel: Record<CompanyRole, string> = {
  admin: "Admin",
  buyer: "Buyer",
  approver: "Approver",
  viewer: "Viewer",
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

export type CompanyDetail = CompanyListItem & {
  members: CompanyMember[]
  addresses: CompanyAddress[]
}

export type CompanyFormValues = {
  name: string
  taxId: string
  taxIdType: string
  paymentTermsDays: string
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
  priceListId?: string | null
  status?: CompanyStatus
}

export type CompanyUpdateInput = {
  id: string
  version: number
  patch: CompanyUpdatePatch
}

/** Company row → editable form values; nulls stay empty rather than a placeholder string. */
export function toCompanyValues(company: CompanyListItem): CompanyFormValues {
  return {
    name: company.name,
    taxId: company.taxId ?? "",
    taxIdType: company.taxIdType ?? "",
    paymentTermsDays: company.paymentTermsDays === null ? "" : String(company.paymentTermsDays),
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
  if (name === "") errors.name = "Name is required."
  else if (name.length > 200) errors.name = "Name must be at most 200 characters."

  const taxId = trimmed(values.taxId)
  if (taxId !== "" && taxId.length > 32) {
    errors.taxId = "Tax id must be at most 32 characters."
  }

  const taxIdType = trimmed(values.taxIdType)
  if (taxIdType !== "" && taxIdType.length < 2) {
    errors.taxIdType = "Tax id type must be at least 2 characters."
  } else if (taxIdType.length > 16) {
    errors.taxIdType = "Tax id type must be at most 16 characters."
  }

  const terms = parsePaymentTerms(values.paymentTermsDays)
  if (Number.isNaN(terms)) {
    errors.paymentTermsDays = "Enter a whole number of days."
  } else if (terms !== null && (terms < 0 || terms > 3650)) {
    errors.paymentTermsDays = "Payment terms must be between 0 and 3650 days."
  }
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

/** Builds an update payload from the version the user loaded, so the API can reject stale saves. */
export function buildCompanyUpdate(
  base: CompanyListItem,
  values: CompanyFormValues,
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
      priceListId: orNull(values.priceListId),
      status: values.status,
    },
  }
  return { input, errors }
}
