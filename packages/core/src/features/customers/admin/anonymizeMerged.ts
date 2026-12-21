import { blogComments, customers, promotionUsage, users } from "@openmers/db"
import { and, eq, inArray, or, type SQL, sql } from "drizzle-orm"
import type { AtomicStatement, Db } from "../../../platform"
import { backInStockErasureStatement } from "../../backInStock"
import { ANONYMOUS_REVIEWER } from "../../reviews"
import { cartErasureStatements } from "./anonymizeCarts"
import { type ErasedIdentity, identityErasureStatements } from "./anonymizeIdentity"

/** Coupon usage rows stay for the per-customer limit; only the e-mail goes. */
export function promotionUsageErasureStatement(
  db: Db,
  customerId: number,
  email: string,
  erased: SQL,
): AtomicStatement {
  return db
    .update(promotionUsage)
    .set({ email: null })
    .where(
      and(
        or(
          eq(promotionUsage.customerId, customerId),
          eq(promotionUsage.email, email.normalize("NFC").trim().toLowerCase()),
        ),
        erased,
      ),
    )
    .toSQL()
}

/**
 * Every row merged into `keeperId`, also through chains (B into A, later A into C). Merge keeps
 * these rows (`merged_into` set, disabled) with their identity, so erasing the keeper must erase them.
 */
export async function loadMergedSources(db: Db, keeperId: number): Promise<ErasedIdentity[]> {
  const found: ErasedIdentity[] = []
  let frontier = [keeperId]
  while (frontier.length > 0) {
    const rows = await db
      .select({
        customerId: customers.id,
        email: customers.email,
        phone: customers.phone,
        userId: customers.userId,
        userEmail: users.email,
      })
      .from(customers)
      .leftJoin(users, eq(users.id, customers.userId))
      .where(and(inArray(customers.mergedInto, frontier), sql`${customers.state} <> 'anonymized'`))
    found.push(...rows)
    frontier = rows.map((r) => r.customerId)
  }
  return found
}

/**
 * Erasure of merged-away rows, gated by the keeper's `erased` so a refused batch touches nothing.
 * Their commercial data already moved to the keeper; what is left is identity and address traces.
 */
export function mergedSourceErasureStatements(
  db: Db,
  sources: ErasedIdentity[],
  erased: SQL,
  now: number,
): AtomicStatement[] {
  return sources.flatMap((who) => [
    // `user_id` is cleared before the users row is deleted below.
    db
      .update(customers)
      .set({
        state: "anonymized",
        email: sql`'anon+' || ${customers.id} || '@invalid'`,
        emailNormalized: sql`'anon+' || ${customers.id} || '@invalid'`,
        emailVerifiedAt: null,
        firstName: null,
        lastName: null,
        companyName: null,
        phone: null,
        locale: null,
        userId: null,
        customFields: null,
        metadata: null,
        privateMetadata: null,
        version: sql`${customers.version} + 1`,
        updatedAt: now,
      })
      .where(and(eq(customers.id, who.customerId), erased))
      .toSQL(),
    ...identityErasureStatements(db, who, erased),
    ...cartErasureStatements(db, who.customerId, who.email, erased),
    db
      .update(blogComments)
      .set({ authorEmail: null, authorName: ANONYMOUS_REVIEWER })
      .where(and(sql`lower(${blogComments.authorEmail}) = lower(${who.email})`, erased))
      .toSQL(),
    backInStockErasureStatement(db, who.customerId, who.email, erased),
    promotionUsageErasureStatement(db, who.customerId, who.email, erased),
    ...(who.userId === null
      ? []
      : [
          db
            .delete(users)
            .where(and(eq(users.id, who.userId), erased))
            .toSQL(),
        ]),
  ])
}
