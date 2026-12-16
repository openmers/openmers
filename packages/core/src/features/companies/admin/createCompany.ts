import { type CompanyStatus, companies } from "@openmers/db"
import { auditStatement } from "../../audit"
import { insertWithPublicId, PUBLIC_ID_PREFIXES } from "../../ids"
import {
  assertCompanyName,
  assertCompanyStatus,
  assertPaymentTerms,
  normalizeTaxId,
  resolveCompanyPriceList,
} from "./statements"
import { auditActorOf, type CompanyAdminCtx } from "./types"

export type CreateCompanyInput = {
  name: string
  taxId?: string | null
  taxIdType?: string | null
  status?: CompanyStatus
  paymentTermsDays?: number | null
  priceListId?: string | null
}

/**
 * Company + audit in one `atomic()`. `status` defaults to `pending`; an unknown type with a value is
 * refused by `normalizeTaxId` before anything is written.
 */
export async function createCompany(
  ctx: CompanyAdminCtx,
  input: CreateCompanyInput,
): Promise<{ publicId: string; version: number }> {
  const p = ctx.platform
  const name = assertCompanyName(input.name)
  const status = input.status ?? "pending"
  assertCompanyStatus(status)
  assertPaymentTerms(input.paymentTermsDays)
  const tax = normalizeTaxId(input.taxIdType, input.taxId)
  const priceListId = await resolveCompanyPriceList(p.db, input.priceListId)

  const publicId = await insertWithPublicId(
    p,
    (id) => [
      p.db
        .insert(companies)
        .values({
          publicId: id,
          name,
          taxId: tax.taxId,
          taxIdType: tax.taxIdType,
          status,
          paymentTermsDays: input.paymentTermsDays ?? null,
          priceListId,
          version: 0,
          createdAt: ctx.now,
          updatedAt: ctx.now,
        })
        .toSQL(),
      auditStatement(
        p.db,
        {
          actor: auditActorOf(ctx),
          action: "companies:create",
          entityType: "company",
          entityPublicId: id,
          after: { publicId: id, name, status, taxIdType: tax.taxIdType, priceListId },
          requestId: ctx.requestId,
        },
        ctx.now,
      ),
    ],
    { prefix: PUBLIC_ID_PREFIXES.companies },
  )
  return { publicId, version: 0 }
}
