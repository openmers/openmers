import {
  accounts,
  addresses,
  authHandoffs,
  authVerifications,
  customerChannels,
  customerConsentState,
  customerGroupMembers,
  customerNotes,
  customerPaymentMethods,
  customers,
  customerTags,
  notificationLog,
  outbox,
  passkeys,
  passwordResetTokens,
  promotionUsage,
  sessions,
  twoFactors,
  users,
  wishlistItems,
} from "@openmers/db"
import { and, eq, inArray, or, sql } from "drizzle-orm"
import { ANONYMOUS_ACTOR, type CtxActor } from "../../../ctx"
import type { Platform } from "../../../platform"
import { auditStatement } from "../../audit"
import { backInStockErasureStatement } from "../../backInStock"
import { reviewAnonymizeStatement } from "../../reviews"
import { auditActorOf } from "../account/auditActor"
import { CustomerError } from "../types"
import { cartErasureStatements } from "./anonymizeCarts"
import { assertAnonymizable, type ReservationReleaser } from "./anonymizeReservations"

export type AnonymizeCustomerInput = {
  customerPublicId: string
  channelId: number
  /** Request clock; defaults to `Date.now()` when called outside a request context. */
  now?: number
  requestId?: string
  actor?: CtxActor
  /** Checkout's release write; without it any open reservation refuses the erasure. */
  releaseReservation?: ReservationReleaser
}

/**
 * GDPR erasure (`11-musteriler`): irreversibly detaches the customer's identity while the commercial
 * record stays. Runs as one `atomic()` batch:
 *
 * - the customer row is kept (orders reference it) only as `state = anonymized`, `anon+<id>@invalid`,
 *   no profile fields and no `user_id`;
 * - the linked account's identity rows and login credentials are removed, so it can never sign in again;
 * - addresses, payment methods, notes, tags, group links, consent state, favourites, back-in-stock
 *   subscriptions and active carts (both also guest ones of the same address) are hard-deleted;
 *   other carts lose their e-mail and addresses;
 * - checkout reservations whose hold ran out with no payment started are released (stock and coupon
 *   usage given back); closed reservation snapshots lose the e-mail, addresses and checkout note
 *   (`anonymizeReservations.ts` lists what stays and why);
 * - reviews stay published but lose the customer link and show an anonymous name;
 * - `consents` (append-only marketing evidence) is untouched; coupon usage rows only lose the e-mail;
 * - orders, payments, refunds, returns and documents are **untouched** for legal retention.
 *
 * A channel-scoped miss reads as `NOT_FOUND`; `legal_hold` refuses with `LEGAL_HOLD`; open orders,
 * open returns or a reservation where money may still arrive (payment started, hold still running)
 * refuse with `ANONYMIZE_BLOCKED`, also when such a payment starts between the check and the batch;
 * an already anonymized row is an idempotent no-op.
 */
export async function anonymizeCustomer(
  platform: Platform,
  input: AnonymizeCustomerInput,
): Promise<{ changed: boolean }> {
  const now = input.now ?? Date.now()
  const db = platform.db

  const [row] = await db
    .select({
      id: customers.id,
      state: customers.state,
      legalHold: customers.legalHold,
      userId: customers.userId,
      email: customers.email,
      phone: customers.phone,
    })
    .from(customers)
    .where(
      and(
        eq(customers.publicId, input.customerPublicId),
        sql`EXISTS (SELECT 1 FROM ${customerChannels}
          WHERE ${customerChannels.customerId} = ${customers.id}
            AND ${customerChannels.channelId} = ${input.channelId})`,
      ),
    )
    .limit(1)
  if (!row) throw new CustomerError("NOT_FOUND", "customer not found")
  if (row.state === "anonymized") return { changed: false }
  if (row.legalHold) throw new CustomerError("LEGAL_HOLD", "customer is under legal hold")
  const person = { customerId: row.id, email: row.email, now, release: input.releaseReservation }
  const reservations = await assertAnonymizable(platform, person)

  const userId = row.userId
  let userEmail: string | null = null
  if (userId !== null) {
    const [user] = await db
      .select({ email: users.email })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1)
    userEmail = user?.email ?? null
  }

  const guard = sql`${customers.state} <> 'anonymized' AND ${customers.legalHold} = 0
    AND ${reservations.guard}`
  // Audit only when this batch actually erased the row (the guarded update above ran).
  const erased = sql`EXISTS (SELECT 1 FROM ${customers} WHERE ${customers.id} = ${row.id}
    AND ${customers.state} = 'anonymized')`
  const verificationMatch = userEmail
    ? sql`(${authVerifications.identifier} = ${userEmail}
        OR ${authVerifications.identifier} LIKE ${`%:${userEmail.replace(/[\\%_]/g, "\\$&")}`} ESCAPE '\\'
        OR ${authVerifications.value} = ${String(userId)})`
    : null

  // Whole JSON text values only, lower() on both sides; not substrings (`joan@` vs `an@`).
  const payloadHas = (value: string) =>
    sql`EXISTS (SELECT 1 FROM json_tree(${outbox.payload}) WHERE type = 'text' AND lower(value) = lower(${value}))`

  const stmts = [
    // Detach the profile first: the default-address FKs and `user_id` must be cleared before those
    // rows are deleted.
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
        defaultShippingAddressId: null,
        defaultBillingAddressId: null,
        customFields: null,
        metadata: null,
        privateMetadata: null,
        version: sql`${customers.version} + 1`,
        updatedAt: now,
      })
      .where(and(eq(customers.id, row.id), guard))
      .toSQL(),
    // Delivery traces: the recipient column is rewritten; unsent jobs for this address are dropped
    // and finished/dead ones lose their payload body (it carries the address and name).
    ...[row.email, row.phone]
      .filter((v): v is string => !!v)
      .flatMap((value) => [
        db
          .update(notificationLog)
          .set({ recipient: `anon+${row.id}@invalid` })
          .where(sql`lower(${notificationLog.recipient}) = lower(${value})`)
          .toSQL(),
        db
          .delete(outbox)
          .where(and(inArray(outbox.status, ["pending", "failed"]), payloadHas(value)))
          .toSQL(),
        db
          .update(outbox)
          .set({ payload: {} })
          .where(and(inArray(outbox.status, ["sent", "dead"]), payloadHas(value)))
          .toSQL(),
      ]),
    db.delete(sessions).where(eq(sessions.customerId, row.id)).toSQL(),
    ...(userId === null
      ? []
      : [
          db.delete(sessions).where(eq(sessions.userId, userId)).toSQL(),
          db.delete(accounts).where(eq(accounts.userId, userId)).toSQL(),
          db.delete(passkeys).where(eq(passkeys.userId, userId)).toSQL(),
          db.delete(twoFactors).where(eq(twoFactors.userId, userId)).toSQL(),
          ...(verificationMatch
            ? [db.delete(authVerifications).where(verificationMatch).toSQL()]
            : []),
          db.delete(passwordResetTokens).where(eq(passwordResetTokens.userId, userId)).toSQL(),
          db.delete(authHandoffs).where(eq(authHandoffs.userId, userId)).toSQL(),
        ]),
    db.delete(customerPaymentMethods).where(eq(customerPaymentMethods.customerId, row.id)).toSQL(),
    db.delete(customerNotes).where(eq(customerNotes.customerId, row.id)).toSQL(),
    db.delete(customerTags).where(eq(customerTags.customerId, row.id)).toSQL(),
    db.delete(customerGroupMembers).where(eq(customerGroupMembers.customerId, row.id)).toSQL(),
    ...cartErasureStatements(db, row.id, row.email, erased),
    ...reservations.statements(erased),
    db.delete(customerConsentState).where(eq(customerConsentState.customerId, row.id)).toSQL(),
    db.delete(addresses).where(eq(addresses.customerId, row.id)).toSQL(),
    db.delete(wishlistItems).where(eq(wishlistItems.customerId, row.id)).toSQL(),
    reviewAnonymizeStatement(db, row.id),
    backInStockErasureStatement(db, row.id, row.email),
    db
      .update(promotionUsage)
      .set({ email: null })
      .where(
        and(
          or(
            eq(promotionUsage.customerId, row.id),
            eq(promotionUsage.email, row.email.normalize("NFC").trim().toLowerCase()),
          ),
          erased,
        ),
      )
      .toSQL(),
    ...(userId === null ? [] : [db.delete(users).where(eq(users.id, userId)).toSQL()]),
    auditStatement(
      db,
      {
        actor: auditActorOf(input.actor ?? ANONYMOUS_ACTOR),
        action: "customers:write",
        entityType: "customer",
        entityPublicId: input.customerPublicId,
        channelId: input.channelId,
        after: { op: "anonymize" },
        requestId: input.requestId,
      },
      now,
      erased,
    ),
  ]

  const result = await platform.atomic(stmts)
  const changed = (result[0] ?? 0) > 0
  if (!changed) {
    // The guarded update lost: either another request anonymized it or a legal hold was added.
    const [current] = await db
      .select({ state: customers.state, legalHold: customers.legalHold })
      .from(customers)
      .where(eq(customers.id, row.id))
      .limit(1)
    if (current?.legalHold) throw new CustomerError("LEGAL_HOLD", "customer is under legal hold")
    if (current?.state !== "anonymized") {
      await assertAnonymizable(platform, person)
      throw new CustomerError("NOT_FOUND", "customer not found")
    }
    return { changed: false }
  }
  return { changed: true }
}
