import { companies, companyMembers, customers } from "@openmers/db"
import { eq, sql } from "drizzle-orm"
import { guardedInsertStatement } from "../../../platform"
import { auditStatement } from "../../audit"
import { insertWithPublicId, newPublicId, PUBLIC_ID_PREFIXES } from "../../ids"
import { assertCompanyName, normalizeTaxId } from "../admin/statements"
import { auditActorOf, type CompanyAdminCtx, CompanyAdminError } from "../admin/types"
import { getOwnCompany, type OwnCompany } from "./getOwnCompany"

export type ApplyCompanyInput = {
  customerId: number
  name: string
  taxId: string
  taxIdType: string
}

/**
 * Creates a `pending` company and the applicant's admin membership in one `atomic()`. A customer
 * may only belong to one company: the membership guard runs inside the insert, not just as a pre-check.
 */
export async function applyCompany(
  ctx: CompanyAdminCtx,
  input: ApplyCompanyInput,
): Promise<OwnCompany> {
  const p = ctx.platform
  const name = assertCompanyName(input.name)
  const tax = normalizeTaxId(input.taxIdType, input.taxId)
  if (!tax.taxId || !tax.taxIdType) {
    throw new CompanyAdminError("INVALID_INPUT", "tax id and type are required")
  }

  const [customer] = await p.db
    .select({
      publicId: customers.publicId,
      state: customers.state,
      emailVerifiedAt: customers.emailVerifiedAt,
    })
    .from(customers)
    .where(eq(customers.id, input.customerId))
    .limit(1)
  if (!customer || customer.state !== "active") {
    throw new CompanyAdminError("FORBIDDEN", "customer account is not active")
  }
  if (customer.emailVerifiedAt === null) {
    throw new CompanyAdminError("FORBIDDEN", "email verification is required")
  }
  if (await getOwnCompany(p, input.customerId)) {
    throw new CompanyAdminError("CONFLICT", "customer already belongs to a company")
  }

  const noMembership = sql`NOT EXISTS (SELECT 1 FROM ${companyMembers}
    WHERE ${companyMembers.customerId} = ${input.customerId})`
  try {
    const companyPublicId = await insertWithPublicId(
      p,
      (publicId) => {
        const memberPublicId = newPublicId(PUBLIC_ID_PREFIXES.company_members)
        const companyExists = sql`EXISTS (SELECT 1 FROM ${companies}
          WHERE ${companies.publicId} = ${publicId})`
        return [
          guardedInsertStatement(
            companies,
            {
              publicId,
              name,
              taxId: tax.taxId,
              taxIdType: tax.taxIdType,
              status: "pending",
              paymentTermsDays: null,
              version: 0,
              createdAt: ctx.now,
              updatedAt: ctx.now,
            },
            noMembership,
          ),
          guardedInsertStatement(
            companyMembers,
            {
              publicId: memberPublicId,
              companyId: sql`(SELECT ${companies.id} FROM ${companies}
                WHERE ${companies.publicId} = ${publicId})`,
              customerId: input.customerId,
              role: "admin",
              createdAt: ctx.now,
              updatedAt: ctx.now,
            },
            sql`${noMembership} AND ${companyExists}`,
          ),
          auditStatement(
            p.db,
            {
              actor: auditActorOf(ctx),
              action: "companies:apply",
              entityType: "company",
              entityPublicId: publicId,
              after: {
                publicId,
                name,
                status: "pending",
                taxIdType: tax.taxIdType,
                customer: customer.publicId,
                role: "admin",
              },
              requestId: ctx.requestId,
            },
            ctx.now,
            companyExists,
          ),
        ]
      },
      { prefix: PUBLIC_ID_PREFIXES.companies },
    )
    const created = await getOwnCompany(p, input.customerId)
    if (!created || created.publicId !== companyPublicId) {
      throw new CompanyAdminError("CONFLICT", "customer already belongs to a company")
    }
    return created
  } catch (error) {
    if (error instanceof CompanyAdminError) throw error
    if (/UNIQUE/i.test(String(error))) {
      throw new CompanyAdminError("CONFLICT", "could not create the company application")
    }
    throw error
  }
}
