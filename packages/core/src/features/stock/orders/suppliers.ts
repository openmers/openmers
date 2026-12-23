import { suppliers } from "@openmers/db"
import { and, asc, eq, gt, isNull, type SQL, sql } from "drizzle-orm"
import { escapeLike } from "../../../lib/like"
import { affected } from "../../../platform"
import { auditStatement } from "../../audit"
import { auditActorOf } from "../../catalog/products/types"
import { newPublicId } from "../../ids"
import { pageSize } from "../levels/listStockLevels"
import { type StockCtx, StockError } from "../types"
import { optionalText } from "./types"

export type SupplierInput = {
  name: string
  contactName?: string | null
  email?: string | null
  phone?: string | null
  address?: string | null
  note?: string | null
}

const shown = {
  id: suppliers.publicId,
  name: suppliers.name,
  contactName: suppliers.contactName,
  email: suppliers.email,
  phone: suppliers.phone,
  address: suppliers.address,
  note: suppliers.note,
  version: suppliers.version,
}

function values(input: SupplierInput) {
  const name = optionalText(input.name, "name")
  if (!name) throw new StockError("INVALID_INPUT", "a supplier needs a name")
  return {
    name,
    contactName: optionalText(input.contactName, "contact name"),
    email: optionalText(input.email, "email", 254),
    phone: optionalText(input.phone, "phone", 40),
    address: optionalText(input.address, "address", 500),
    note: optionalText(input.note, "note", 1000),
  }
}

export async function listSuppliers(
  ctx: Pick<StockCtx, "platform">,
  input: { q?: string; cursor?: string; limit?: number } = {},
) {
  const limit = pageSize(input.limit)
  const filters: SQL[] = [isNull(suppliers.deletedAt)]
  if (input.cursor) {
    if (!/^\d{1,16}$/.test(input.cursor)) throw new StockError("INVALID_INPUT", "invalid cursor")
    filters.push(gt(suppliers.id, Number(input.cursor)))
  }
  const q = input.q?.trim()
  if (q) filters.push(sql`${suppliers.name} LIKE ${`%${escapeLike(q)}%`} ESCAPE '\\'`)
  const rows = await ctx.platform.db
    .select({ rowId: suppliers.id, ...shown })
    .from(suppliers)
    .where(and(...filters))
    .orderBy(asc(suppliers.id))
    .limit(limit + 1)
  const page = rows.slice(0, limit)
  return {
    items: page.map(({ rowId: _, ...row }) => row),
    nextCursor: rows.length > limit ? String(page.at(-1)?.rowId) : null,
  }
}

const audit = (ctx: StockCtx, publicId: string, after: unknown, when?: SQL) =>
  auditStatement(
    ctx.platform.db,
    {
      actor: auditActorOf(ctx),
      action: "stock:write",
      entityType: "supplier",
      entityPublicId: publicId,
      after,
      requestId: ctx.requestId,
    },
    ctx.now,
    when,
  )

export async function createSupplier(ctx: StockCtx, input: SupplierInput) {
  const row = values(input)
  const publicId = newPublicId("sup_")
  await ctx.platform.atomic([
    ctx.platform.db
      .insert(suppliers)
      .values({ publicId, ...row, createdAt: ctx.now, updatedAt: ctx.now })
      .toSQL(),
    audit(ctx, publicId, { name: row.name }),
  ])
  return { id: publicId }
}

async function write(
  ctx: StockCtx,
  input: { id: string; version: number },
  set: Partial<typeof suppliers.$inferInsert>,
) {
  const current = and(
    eq(suppliers.publicId, input.id),
    eq(suppliers.version, input.version),
    isNull(suppliers.deletedAt),
  )
  const result = await ctx.platform.atomic([
    audit(
      ctx,
      input.id,
      set.deletedAt ? { deletedAt: set.deletedAt } : { name: set.name },
      sql`EXISTS (SELECT 1 FROM ${suppliers} WHERE ${current})`,
    ),
    ctx.platform.db
      .update(suppliers)
      .set({ ...set, version: input.version + 1, updatedAt: ctx.now })
      .where(current)
      .toSQL(),
  ])
  if (affected(result, 1)) return
  const [row] = await ctx.platform.db
    .select({ deletedAt: suppliers.deletedAt })
    .from(suppliers)
    .where(eq(suppliers.publicId, input.id))
  if (!row || row.deletedAt !== null) throw new StockError("NOT_FOUND", "supplier not found")
  throw new StockError("CONFLICT", "the supplier was changed by someone else")
}

/** Replaces the supplier's details. */
export const updateSupplier = (
  ctx: StockCtx,
  input: SupplierInput & { id: string; version: number },
) => write(ctx, input, values(input))

/** Hides the supplier; its past purchase orders keep its name. */
export const deleteSupplier = (ctx: StockCtx, input: { id: string; version: number }) =>
  write(ctx, input, { deletedAt: ctx.now })
