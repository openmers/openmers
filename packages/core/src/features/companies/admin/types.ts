import type { CompanyMemberRole, CompanyStatus } from "@openmers/db"
import type { Ctx } from "../../../ctx"
import { DomainError, registerDomainStatus } from "../../../errors"
import type { AuditActor } from "../../audit"

/** Expected company admin errors carry a stable code (mapped to HTTP status in the API layer). */
export type CompanyAdminErrorCode = "INVALID_INPUT" | "NOT_FOUND" | "CONFLICT"

const COMPANY_ADMIN_STATUS = {
  INVALID_INPUT: 400,
  NOT_FOUND: 404,
  CONFLICT: 409,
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
  version: number
  createdAt: number
  updatedAt: number
}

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

export type CompanyDetail = CompanySummary & { members: CompanyMemberSummary[] }

/** `audit_log` actor; anonymous/customer callers are recorded as system. */
export function auditActorOf(ctx: CompanyAdminCtx): AuditActor {
  const { actor } = ctx
  if (actor.type === "admin" || actor.type === "app" || actor.type === "apiKey") {
    return { type: actor.type, id: actor.id }
  }
  return { type: "system" }
}
