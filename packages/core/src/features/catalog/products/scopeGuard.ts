import { products } from "@openmers/db"
import { and, eq, type SQL, sql } from "drizzle-orm"
import { type AtomicStatement, guardedInsertStatement } from "../../../platform"
import { newPublicId, PUBLIC_ID_PREFIXES } from "../../ids"
import { productChannelStatements } from "./statements"
import type { CatalogCtx } from "./types"

// A create runs as one `atomic()` without an interactive transaction, so "is the new product inside the
// caller's record policy" is checked by the last statement of the batch: when it is not, that statement
// inserts a product row with a NULL `public_id`, the NOT NULL failure rolls the whole batch back and
// `mapWriteError` turns it into `FORBIDDEN`. Nothing is left behind.

/** The caller's record policy as a condition on `products`; a new product must match it. */
export type ProductScope = SQL

/** Fails the batch when `productPublicId` does not match `scope`. */
export function scopeGuardStatement(
  productPublicId: string,
  scope: ProductScope,
  now: number,
): AtomicStatement {
  const where = and(eq(products.publicId, productPublicId), scope)
  return guardedInsertStatement(
    products,
    { publicId: sql`NULL`, version: 0, createdAt: now, updatedAt: now },
    sql`NOT EXISTS (SELECT 1 FROM ${products} WHERE ${where})`,
  )
}

/**
 * Whether a brand-new product would match `scope`, without writing: the links a create gives every
 * product (request channel + default, no collections) are written under a probe id and always rolled
 * back, by the guard when out of scope or else by inserting the probe twice. Used by previews.
 */
export async function newProductInScope(ctx: CatalogCtx, scope: ProductScope): Promise<boolean> {
  const probe = newPublicId(PUBLIC_ID_PREFIXES.products)
  const insert: AtomicStatement = ctx.platform.db
    .insert(products)
    .values({ publicId: probe, version: 0, createdAt: ctx.now, updatedAt: ctx.now })
    .toSQL()
  try {
    await ctx.platform.atomic([
      insert,
      ...productChannelStatements(probe, ctx.channel.id, ctx.now),
      scopeGuardStatement(probe, scope, ctx.now),
      insert,
    ])
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (!/products\.public_id/i.test(message)) throw error
    if (/UNIQUE/i.test(message)) return true
    if (/NOT NULL/i.test(message)) return false
    throw error
  }
  throw new Error("scope probe was not rolled back")
}
