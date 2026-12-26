import { type CompanyStatus, companies } from "@openmers/db"
import { and, eq, sql } from "drizzle-orm"
import { type AtomicStatement, affected } from "../../../platform"
import { auditStatement } from "../../audit"
import { enqueueStatement } from "../../outbox"
import {
  assertCompanyName,
  assertCompanyStatus,
  assertPaymentTerms,
  classifyCompanyMiss,
  normalizeTaxId,
  resolveCompanyPriceList,
} from "./statements"
import { auditActorOf, type CompanyAdminCtx, CompanyAdminError, type CreditLimit } from "./types"

export type CompanyPatch = {
  name?: string
  taxId?: string | null
  taxIdType?: string | null
  paymentTermsDays?: number | null
  creditLimit?: CreditLimit | null
  approvalLimit?: CreditLimit | null
  priceListId?: string | null
  status?: CompanyStatus
}

export type UpdateCompanyInput = {
  publicId: string
  /** The version the client saw; a concurrent write returns `CONFLICT`. */
  version: number
  patch: CompanyPatch
}

/**
 * Update conditional on `version`; the audit row is bound to the old version and the bumping
 * `UPDATE` runs last, so a race-losing call writes nothing and returns `CONFLICT`.
 */
export async function updateCompany(
  ctx: CompanyAdminCtx,
  input: UpdateCompanyInput,
): Promise<{ publicId: string; version: number }> {
  const p = ctx.platform
  const [row] = await p.db
    .select({
      id: companies.id,
      status: companies.status,
      taxId: companies.taxId,
      taxIdType: companies.taxIdType,
    })
    .from(companies)
    .where(eq(companies.publicId, input.publicId))
    .limit(1)
  if (!row) throw new CompanyAdminError("NOT_FOUND", "company not found")

  const patch: Partial<typeof companies.$inferInsert> = {}
  if (input.patch.name !== undefined) patch.name = assertCompanyName(input.patch.name)
  if (input.patch.status !== undefined) {
    assertCompanyStatus(input.patch.status)
    patch.status = input.patch.status
  }
  if (input.patch.paymentTermsDays !== undefined) {
    assertPaymentTerms(input.patch.paymentTermsDays)
    patch.paymentTermsDays = input.patch.paymentTermsDays
  }
  if (input.patch.creditLimit !== undefined) {
    patch.creditLimit = input.patch.creditLimit?.amount ?? null
    patch.creditCurrency = input.patch.creditLimit?.currency ?? null
  }
  if (input.patch.approvalLimit !== undefined) {
    patch.approvalFrom = input.patch.approvalLimit?.amount ?? null
    patch.approvalCurrency = input.patch.approvalLimit?.currency ?? null
  }
  if (input.patch.priceListId !== undefined) {
    patch.priceListId = await resolveCompanyPriceList(p.db, input.patch.priceListId)
  }
  if (input.patch.taxId !== undefined || input.patch.taxIdType !== undefined) {
    const tax = normalizeTaxId(
      input.patch.taxIdType === undefined ? row.taxIdType : input.patch.taxIdType,
      input.patch.taxId === undefined ? row.taxId : input.patch.taxId,
    )
    patch.taxId = tax.taxId
    patch.taxIdType = tax.taxIdType
  }

  const next = input.version + 1
  const guard = sql`EXISTS (SELECT 1 FROM ${companies}
    WHERE ${companies.publicId} = ${input.publicId} AND ${companies.version} = ${input.version})`
  const stmts: AtomicStatement[] = [
    auditStatement(
      p.db,
      {
        actor: auditActorOf(ctx),
        action: "companies:update",
        entityType: "company",
        entityPublicId: input.publicId,
        after: { publicId: input.publicId, version: next, fields: Object.keys(patch) },
        requestId: ctx.requestId,
      },
      ctx.now,
      guard,
    ),
  ]
  const decision =
    row.status === "pending" && (patch.status === "approved" || patch.status === "suspended")
      ? patch.status
      : null
  if (decision !== null) {
    const transitionGuard = sql`EXISTS (SELECT 1 FROM ${companies}
      WHERE ${companies.publicId} = ${input.publicId} AND ${companies.version} = ${input.version}
        AND ${companies.status} = 'pending')`
    stmts.push(
      enqueueStatement(
        p.db,
        {
          kind: "event",
          event: decision === "approved" ? "company.approved" : "company.rejected",
          payload: { company: input.publicId, status: decision },
        },
        ctx.now,
        transitionGuard,
      ),
    )
  }
  stmts.push(
    p.db
      .update(companies)
      .set({ ...patch, version: sql`${companies.version} + 1`, updatedAt: ctx.now })
      .where(and(eq(companies.publicId, input.publicId), eq(companies.version, input.version)))
      .toSQL(),
  )

  const result = await p.atomic(stmts)
  if (!affected(result, stmts.length - 1)) await classifyCompanyMiss(p.db, input.publicId)
  return { publicId: input.publicId, version: next }
}
