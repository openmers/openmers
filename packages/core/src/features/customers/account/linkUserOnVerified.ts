import { customerChannels, customers, users } from "@openmers/db"
import { and, eq, isNull, ne, type SQL, sql } from "drizzle-orm"
import type { AtomicStatement } from "../../../platform"
import { insertWithPublicId } from "../../ids"
import { normalizeEmail } from "../email/normalizeEmail"
import { resolveMergeTarget } from "../merge/resolveMergeTarget"
import type { CustomersCtx } from "../types"

export type LinkedCustomer = { customerId: number; publicId: string }

/**
 * Binds `customers.user_id` after the account's email is verified (11-musteriler §3). Before that the
 * customer row (and its guest orders) stays unbound, so signing up with someone else's email reveals
 * nothing. The guest row for the same email is reused (one row per email); if there is none, a
 * `source = register` row is created. Returns `null` when the user is not verified, the row is already
 * bound to another user, or the customer is anonymized. A row merged away keeps its email: the user is then
 * bound to the active row it was merged into (also through chains), or to nothing when there is none.
 * A row without a name takes the one given at sign-up.
 */
export async function linkUserOnVerified(
  ctx: CustomersCtx,
  input: { userId: number; channelId?: number | null },
): Promise<LinkedCustomer | null> {
  const p = ctx.platform
  const [user] = await p.db
    .select({ email: users.email, name: users.name, verified: users.emailVerified })
    .from(users)
    .where(eq(users.id, input.userId))
    .limit(1)
  if (!user?.verified) return null
  const emailNormalized = normalizeEmail(user.email)
  const name = splitName(user.name)
  // The verified flag is checked again inside the write: a concurrent email change cannot slip through.
  const verified = sql`EXISTS (SELECT 1 FROM ${users} WHERE ${users.id} = ${input.userId}
    AND ${users.emailVerified} = 1)`

  const channelId = input.channelId ?? null
  const [byEmail] = await p.db
    .select({ id: customers.id, mergedInto: customers.mergedInto })
    .from(customers)
    .where(eq(customers.emailNormalized, emailNormalized))
    .limit(1)
  if (byEmail && byEmail.mergedInto !== null) {
    const target = await resolveMergeTarget(p.db, byEmail.id)
    if (target?.state !== "active" || target.userId !== null) return null
    const live = and(
      eq(customers.id, target.id),
      isNull(customers.mergedInto),
      eq(customers.state, "active"),
    )
    await p.atomic(bindStatements(ctx, input.userId, name, live, verified, channelId))
    return boundCustomer(ctx, input.userId)
  }

  await insertWithPublicId(
    p,
    (publicId) => {
      return [
        p.db
          .insert(customers)
          .values({
            publicId,
            email: user.email,
            emailNormalized,
            source: "register",
            createdAt: ctx.now,
            updatedAt: ctx.now,
          })
          .onConflictDoNothing({ target: customers.emailNormalized })
          .toSQL(),
        ...bindStatements(
          ctx,
          input.userId,
          name,
          and(eq(customers.emailNormalized, emailNormalized), isNull(customers.mergedInto)),
          verified,
          channelId,
        ),
      ]
    },
    { prefix: "cus_" },
  )

  return boundCustomer(ctx, input.userId)
}

/** The sign-up form asks for one name; its last word is the family name. */
function splitName(name: string): { first: string | null; last: string | null } {
  const words = name.trim().split(/\s+/)
  const last = words.length > 1 ? (words.pop() ?? null) : null
  return { first: words.join(" ") || null, last }
}

/**
 * Binds the unbound, non-anonymized customer picked by `where` to the user, guarded in SQL so a concurrent
 * merge, email change or second bind cannot slip in; then links the bound customer to the channel.
 */
function bindStatements(
  ctx: CustomersCtx,
  userId: number,
  name: { first: string | null; last: string | null },
  where: SQL | undefined,
  verified: SQL,
  channelId: number | null,
): AtomicStatement[] {
  const p = ctx.platform
  const unnamed = sql`${customers.firstName} IS NULL AND ${customers.lastName} IS NULL`
  const statements: AtomicStatement[] = [
    p.db
      .update(customers)
      .set({
        userId,
        firstName: sql`CASE WHEN ${unnamed} THEN ${name.first} ELSE ${customers.firstName} END`,
        lastName: sql`CASE WHEN ${unnamed} THEN ${name.last} ELSE ${customers.lastName} END`,
        emailVerifiedAt: sql`coalesce(${customers.emailVerifiedAt}, ${ctx.now})`,
        version: sql`${customers.version} + 1`,
        updatedAt: ctx.now,
      })
      .where(
        and(
          where,
          isNull(customers.userId),
          ne(customers.state, "anonymized"),
          verified,
          sql`NOT EXISTS (SELECT 1 FROM ${customers} c2 WHERE c2.user_id = ${userId})`,
        ),
      )
      .toSQL(),
  ]
  if (channelId !== null) {
    // The channel link goes to the customer this user is bound to, if the bind above actually took.
    const customerId = sql`(SELECT ${customers.id} FROM ${customers}
      WHERE ${customers.userId} = ${userId} AND ${customers.state} <> 'anonymized')`
    statements.push(
      p.db
        .insert(customerChannels)
        .values({ customerId, channelId, createdAt: ctx.now })
        .onConflictDoNothing()
        .toSQL(),
    )
  }
  return statements
}

async function boundCustomer(ctx: CustomersCtx, userId: number): Promise<LinkedCustomer | null> {
  const [row] = await ctx.platform.db
    .select({ id: customers.id, publicId: customers.publicId })
    .from(customers)
    .where(and(eq(customers.userId, userId), ne(customers.state, "anonymized")))
    .limit(1)
  return row ? { customerId: row.id, publicId: row.publicId } : null
}
