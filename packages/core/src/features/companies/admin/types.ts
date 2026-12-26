import type { CompanyAddressType, CompanyMemberRole, CompanyStatus } from "@openmers/db"
import type { Ctx } from "../../../ctx"
import { DomainError, registerDomainStatus } from "../../../errors"
import type { AuditActor } from "../../audit"

/** Expected company admin errors carry a stable code (mapped to HTTP status in the API layer). */
export type CompanyAdminErrorCode =
  | "INVALID_INPUT"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "LIMIT_EXCEEDED"

const COMPANY_ADMIN_STATUS = {
  INVALID_INPUT: 400,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  LIMIT_EXCEEDED: 409,
} as const satisfies Record<CompanyAdminErrorCode, number>
registerDomainStatus(COMPANY_ADMIN_STATUS)

export class CompanyAdminError extends DomainError<CompanyAdminErrorCode> {
  constructor(
    readonly code: CompanyAdminErrorCode,
    message: string,
  ) {
    super(message, COMPANY_ADMIN_STATUS[code])
  }
}

/** The part of `Ctx` company writes need; the audit actor is derived from it. */
export type CompanyAdminCtx = Pick<Ctx, "platform" | "actor" | "now" | "requestId">

export type CompanySummary = {
  publicId: string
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

export type CompanyListItem = CompanySummary & {
  /** E-mail and name of its first administrator. */
  contact: { email: string; name: string | null } | null
  /** Orders that were not cancelled, and what they came to per currency. */
  orderCount: number
  sales: { currency: string; amount: number }[]
}

export type CreditLimit = { amount: number; currency: string }

export type CompanyMemberSummary = {
  publicId: string
  customerPublicId: string
  email: string
  firstName: string | null
  lastName: string | null
  role: CompanyMemberRole
  createdAt: number
  updatedAt: number
}

export type CompanyAddressSummary = {
  publicId: string
  type: CompanyAddressType
  label: string | null
  contactName: string | null
  addressLine1: string
  addressLine2: string | null
  city: string
  region: string | null
  district: string | null
  postalCode: string | null
  country: string
  phone: string | null
  createdAt: number
  updatedAt: number
}

export type CompanyDetail = CompanySummary & {
  /** Most the company may owe on orders paid later; `null` = no limit. */
  creditLimit: CreditLimit | null
  /** Buyers' orders of this amount or more wait for an approver; `null` = none do. */
  approvalLimit: CreditLimit | null
  /** What it owes now on orders paid later, per currency. */
  owed: CreditLimit[]
  members: CompanyMemberSummary[]
  addresses: CompanyAddressSummary[]
}

/** `audit_log` actor; anonymous/customer callers are recorded as system. */
export function auditActorOf(ctx: CompanyAdminCtx): AuditActor {
  const { actor } = ctx
  if (actor.type === "admin" || actor.type === "app" || actor.type === "apiKey") {
    return { type: actor.type, id: actor.id }
  }
  return { type: "system" }
}
