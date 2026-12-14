import { type CompanyAddressType, companies, companyAddresses } from "@openmers/db"
import { and, eq, sql } from "drizzle-orm"
import { z } from "zod"
import { addressFields } from "../../../lib/address"
import { type AtomicStatement, affected, guardedInsertStatement } from "../../../platform"
import { auditStatement } from "../../audit"
import { newPublicId, PUBLIC_ID_PREFIXES } from "../../ids"
import { auditActorOf, type CompanyAdminCtx, CompanyAdminError } from "./types"

/** At most 50 addresses per company (`02-sirket-hesaplari` §1). */
export const COMPANY_ADDRESS_LIMIT = 50

/**
 * Company address fields reuse the customer address rules for every stored column; only the extra
 * `type` and the single `contactName` are company-specific (no tax id or custom fields).
 */
export const companyAddressSchema = addressFields
  .pick({
    label: true,
    addressLine1: true,
    addressLine2: true,
    city: true,
    region: true,
    district: true,
    postalCode: true,
    country: true,
    phone: true,
  })
  .extend({
    type: z.enum(["shipping", "billing"]),
    contactName: z.string().trim().max(100).nullish(),
  })

export type CompanyAddress = z.output<typeof companyAddressSchema>
export type CompanyAddressInput = z.input<typeof companyAddressSchema>

function parseCompanyAddress(input: unknown): CompanyAddress {
  const parsed = companyAddressSchema.safeParse(input)
  if (!parsed.success) throw new CompanyAdminError("INVALID_INPUT", parsed.error.message)
  return parsed.data
}

async function companyIdOf(ctx: CompanyAdminCtx, companyPublicId: string): Promise<number> {
  const [company] = await ctx.platform.db
    .select({ id: companies.id })
    .from(companies)
    .where(eq(companies.publicId, companyPublicId))
    .limit(1)
  if (!company) throw new CompanyAdminError("NOT_FOUND", "company not found")
  return company.id
}

async function addressIdOf(
  ctx: CompanyAdminCtx,
  companyId: number,
  addressPublicId: string,
): Promise<{ id: number; type: CompanyAddressType }> {
  const [row] = await ctx.platform.db
    .select({ id: companyAddresses.id, type: companyAddresses.type })
    .from(companyAddresses)
    .where(
      and(
        eq(companyAddresses.publicId, addressPublicId),
        eq(companyAddresses.companyId, companyId),
      ),
    )
    .limit(1)
  if (!row) throw new CompanyAdminError("NOT_FOUND", "company address not found")
  return row
}

function addressColumns(a: CompanyAddress) {
  return {
    label: a.label ?? null,
    contactName: a.contactName ?? null,
    addressLine1: a.addressLine1,
    addressLine2: a.addressLine2 ?? null,
    city: a.city,
    region: a.region ?? null,
    district: a.district ?? null,
    postalCode: a.postalCode ?? null,
    country: a.country,
    phone: a.phone ?? null,
  }
}

export type AddCompanyAddressInput = { companyPublicId: string; address: unknown }

/** Adds one address (audit stores ids and type only, never the address text). */
export async function addCompanyAddress(
  ctx: CompanyAdminCtx,
  input: AddCompanyAddressInput,
): Promise<{ publicId: string }> {
  const p = ctx.platform
  const address = parseCompanyAddress(input.address)
  const companyId = await companyIdOf(ctx, input.companyPublicId)
  const publicId = newPublicId(PUBLIC_ID_PREFIXES.company_addresses)
  const count = sql`(SELECT count(*) FROM ${companyAddresses} WHERE ${companyAddresses.companyId} = ${companyId})`
  const exists = sql`EXISTS (SELECT 1 FROM ${companyAddresses} WHERE ${companyAddresses.publicId} = ${publicId})`
  const stmts: AtomicStatement[] = [
    guardedInsertStatement(
      companyAddresses,
      {
        publicId,
        companyId,
        type: address.type,
        ...addressColumns(address),
        createdAt: ctx.now,
        updatedAt: ctx.now,
      },
      sql`${count} < ${COMPANY_ADDRESS_LIMIT}`,
    ),
    auditStatement(
      p.db,
      {
        actor: auditActorOf(ctx),
        action: "companies:address_add",
        entityType: "company",
        entityPublicId: input.companyPublicId,
        after: { address: publicId, type: address.type },
        requestId: ctx.requestId,
      },
      ctx.now,
      exists,
    ),
  ]
  const result = await p.atomic(stmts)
  if (!affected(result, 0)) {
    throw new CompanyAdminError(
      "LIMIT_EXCEEDED",
      `at most ${COMPANY_ADDRESS_LIMIT} addresses per company`,
    )
  }
  return { publicId }
}

export type UpdateCompanyAddressInput = {
  companyPublicId: string
  addressPublicId: string
  address: unknown
}

/** Replaces one company address; a concurrent type change makes the guarded write a miss. */
export async function updateCompanyAddress(
  ctx: CompanyAdminCtx,
  input: UpdateCompanyAddressInput,
): Promise<{ publicId: string }> {
  const p = ctx.platform
  const address = parseCompanyAddress(input.address)
  const companyId = await companyIdOf(ctx, input.companyPublicId)
  const row = await addressIdOf(ctx, companyId, input.addressPublicId)
  const stillOld = sql`EXISTS (SELECT 1 FROM ${companyAddresses}
    WHERE ${companyAddresses.id} = ${row.id} AND ${companyAddresses.type} = ${row.type})`
  const stmts: AtomicStatement[] = [
    auditStatement(
      p.db,
      {
        actor: auditActorOf(ctx),
        action: "companies:address_update",
        entityType: "company",
        entityPublicId: input.companyPublicId,
        before: { address: input.addressPublicId, type: row.type },
        after: { address: input.addressPublicId, type: address.type },
        requestId: ctx.requestId,
      },
      ctx.now,
      stillOld,
    ),
    p.db
      .update(companyAddresses)
      .set({ type: address.type, ...addressColumns(address), updatedAt: ctx.now })
      .where(and(eq(companyAddresses.id, row.id), eq(companyAddresses.type, row.type)))
      .toSQL(),
  ]
  const result = await p.atomic(stmts)
  if (!affected(result, stmts.length - 1)) {
    throw new CompanyAdminError("NOT_FOUND", "company address not found")
  }
  return { publicId: input.addressPublicId }
}

export type RemoveCompanyAddressInput = { companyPublicId: string; addressPublicId: string }

/** Hard-deletes one company address and its audit row together. */
export async function removeCompanyAddress(
  ctx: CompanyAdminCtx,
  input: RemoveCompanyAddressInput,
): Promise<{ changed: true }> {
  const p = ctx.platform
  const companyId = await companyIdOf(ctx, input.companyPublicId)
  const row = await addressIdOf(ctx, companyId, input.addressPublicId)
  const exists = sql`EXISTS (SELECT 1 FROM ${companyAddresses} WHERE ${companyAddresses.id} = ${row.id})`
  const stmts: AtomicStatement[] = [
    auditStatement(
      p.db,
      {
        actor: auditActorOf(ctx),
        action: "companies:address_remove",
        entityType: "company",
        entityPublicId: input.companyPublicId,
        before: { address: input.addressPublicId, type: row.type },
        requestId: ctx.requestId,
      },
      ctx.now,
      exists,
    ),
    p.db.delete(companyAddresses).where(eq(companyAddresses.id, row.id)).toSQL(),
  ]
  const result = await p.atomic(stmts)
  if (!affected(result, stmts.length - 1)) {
    throw new CompanyAdminError("NOT_FOUND", "company address not found")
  }
  return { changed: true }
}
