import { type CompanyMemberRole, companies, companyMembers, customers } from "@openmers/db"
import { and, eq, sql } from "drizzle-orm"
import { type AtomicStatement, affected } from "../../../platform"
import { auditStatement } from "../../audit"
import { insertWithPublicId, PUBLIC_ID_PREFIXES } from "../../ids"
import { assertCompanyRole, mapCompanyWriteError } from "./statements"
import { auditActorOf, type CompanyAdminCtx, CompanyAdminError } from "./types"

export type AddCompanyMemberInput = {
  companyPublicId: string
  customerPublicId: string
  role: CompanyMemberRole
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

async function memberIdOf(
  ctx: CompanyAdminCtx,
  companyPublicId: string,
  memberPublicId: string,
): Promise<{ id: number; role: CompanyMemberRole }> {
  const [member] = await ctx.platform.db
    .select({ id: companyMembers.id, role: companyMembers.role })
    .from(companyMembers)
    .innerJoin(companies, eq(companies.id, companyMembers.companyId))
    .where(
      and(eq(companies.publicId, companyPublicId), eq(companyMembers.publicId, memberPublicId)),
    )
    .limit(1)
  if (!member) throw new CompanyAdminError("NOT_FOUND", "company member not found")
  return member
}

/**
 * Adds an existing customer to a company. Anonymized customers cannot join; a second membership for
 * the same company/customer pair is `CONFLICT` through the unique index.
 */
export async function addCompanyMember(
  ctx: CompanyAdminCtx,
  input: AddCompanyMemberInput,
): Promise<{ publicId: string }> {
  assertCompanyRole(input.role)
  const p = ctx.platform
  const companyId = await companyIdOf(ctx, input.companyPublicId)
  const [customer] = await p.db
    .select({ id: customers.id })
    .from(customers)
    .where(
      and(eq(customers.publicId, input.customerPublicId), sql`${customers.state} <> 'anonymized'`),
    )
    .limit(1)
  if (!customer) throw new CompanyAdminError("NOT_FOUND", "customer not found")

  try {
    const publicId = await insertWithPublicId(
      p,
      (id) => [
        p.db
          .insert(companyMembers)
          .values({
            publicId: id,
            companyId,
            customerId: customer.id,
            role: input.role,
            createdAt: ctx.now,
            updatedAt: ctx.now,
          })
          .toSQL(),
        auditStatement(
          p.db,
          {
            actor: auditActorOf(ctx),
            action: "companies:member_add",
            entityType: "company",
            entityPublicId: input.companyPublicId,
            after: { member: id, customer: input.customerPublicId, role: input.role },
            requestId: ctx.requestId,
          },
          ctx.now,
        ),
      ],
      { prefix: PUBLIC_ID_PREFIXES.company_members },
    )
    return { publicId }
  } catch (error) {
    mapCompanyWriteError(error)
  }
}

export type UpdateCompanyMemberInput = {
  companyPublicId: string
  memberPublicId: string
  role: CompanyMemberRole
}

/** Role change; writing the same role is an idempotent no-op without an audit row. */
export async function updateCompanyMember(
  ctx: CompanyAdminCtx,
  input: UpdateCompanyMemberInput,
): Promise<{ changed: boolean }> {
  assertCompanyRole(input.role)
  const p = ctx.platform
  const member = await memberIdOf(ctx, input.companyPublicId, input.memberPublicId)
  if (member.role === input.role) return { changed: false }

  const stillOld = sql`EXISTS (SELECT 1 FROM ${companyMembers}
    WHERE ${companyMembers.id} = ${member.id} AND ${companyMembers.role} = ${member.role})`
  const stmts: AtomicStatement[] = [
    auditStatement(
      p.db,
      {
        actor: auditActorOf(ctx),
        action: "companies:member_update",
        entityType: "company",
        entityPublicId: input.companyPublicId,
        before: { member: input.memberPublicId, role: member.role },
        after: { member: input.memberPublicId, role: input.role },
        requestId: ctx.requestId,
      },
      ctx.now,
      stillOld,
    ),
    p.db
      .update(companyMembers)
      .set({ role: input.role, updatedAt: ctx.now })
      .where(and(eq(companyMembers.id, member.id), eq(companyMembers.role, member.role)))
      .toSQL(),
  ]
  const result = await p.atomic(stmts)
  if (!affected(result, stmts.length - 1)) {
    throw new CompanyAdminError("NOT_FOUND", "company member not found")
  }
  return { changed: true }
}

export type RemoveCompanyMemberInput = {
  companyPublicId: string
  memberPublicId: string
}

/** Hard-deletes one membership and its audit row together. */
export async function removeCompanyMember(
  ctx: CompanyAdminCtx,
  input: RemoveCompanyMemberInput,
): Promise<{ changed: true }> {
  const p = ctx.platform
  const member = await memberIdOf(ctx, input.companyPublicId, input.memberPublicId)
  const exists = sql`EXISTS (SELECT 1 FROM ${companyMembers}
    WHERE ${companyMembers.id} = ${member.id})`
  const stmts: AtomicStatement[] = [
    auditStatement(
      p.db,
      {
        actor: auditActorOf(ctx),
        action: "companies:member_remove",
        entityType: "company",
        entityPublicId: input.companyPublicId,
        before: { member: input.memberPublicId, role: member.role },
        requestId: ctx.requestId,
      },
      ctx.now,
      exists,
    ),
    p.db.delete(companyMembers).where(eq(companyMembers.id, member.id)).toSQL(),
  ]
  const result = await p.atomic(stmts)
  if (!affected(result, stmts.length - 1)) {
    throw new CompanyAdminError("NOT_FOUND", "company member not found")
  }
  return { changed: true }
}
