import { offerSignups as signups } from "@openmers/db"
import { and, desc, eq, type SQL, sql } from "drizzle-orm"
import type { AtomicStatement, Db, Platform } from "../../platform"

export type OfferSignup = { prize: number | null; code: string | null; expiresAt: number | null }

const columns = { prize: signups.prize, code: signups.code, expiresAt: signups.expiresAt }

export async function findSignup(
  db: Db,
  offerId: number,
  email: string,
): Promise<OfferSignup | null> {
  const [found] = await db
    .select(columns)
    .from(signups)
    .where(and(eq(signups.offerId, offerId), eq(signups.email, email)))
  return found ?? null
}

/** Keeps the first answer an address got; false when it already had one. */
export async function addSignup(
  p: Pick<Platform, "db" | "atomic">,
  row: OfferSignup & { offerId: number; email: string },
  now: number,
): Promise<boolean> {
  const [added] = await p.atomic([
    p.db
      .insert(signups)
      .values({ ...row, createdAt: now })
      .onConflictDoNothing()
      .toSQL(),
  ])
  return Boolean(added)
}

/** Erasure: every sign-up of the address goes, only when `ok` holds. */
export const signupErasureStatement = (db: Db, email: string | null, ok: SQL): AtomicStatement =>
  db
    .delete(signups)
    .where(and(email ? eq(signups.email, email.trim().toLowerCase()) : sql`0`, ok))
    .toSQL()

/** Data export of a customer. */
export const exportSignups = (db: Db, email: string | null, limit: number) =>
  db
    .select({ ...columns, createdAt: signups.createdAt })
    .from(signups)
    .where(eq(signups.email, email?.trim().toLowerCase() ?? ""))
    .orderBy(desc(signups.createdAt), desc(signups.id))
    .limit(limit)
