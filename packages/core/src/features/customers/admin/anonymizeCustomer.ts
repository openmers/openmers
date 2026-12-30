import {
  addresses,
  blogComments,
  companyMembers,
  customerChannels,
  customerConsentState,
  customerGroupMembers,
  customerNotes,
  customerPaymentMethods,
  customers,
  customerTags,
  users,
  wishlistItems,
} from "@openmers/db"
import { and, eq, type SQL, sql } from "drizzle-orm"
import { ANONYMOUS_ACTOR, type CtxActor } from "../../../ctx"
import type { Platform } from "../../../platform"
import { auditStatement } from "../../audit"
import { backInStockErasureStatement } from "../../backInStock"
import { ANONYMOUS_REVIEWER, reviewAnonymizeStatement } from "../../reviews"
import { auditActorOf } from "../account/auditActor"
import { automationErasureStatements } from "../automationTraces"
import { telegramErasureStatements } from "../consents/telegram"
import { whatsappErasureStatement } from "../consents/whatsapp"
import { CustomerError } from "../types"
import { cartErasureStatements, orderLinkErasureStatement } from "./anonymizeCarts"
import { identityErasureStatements } from "./anonymizeIdentity"
import {
  loadMergedSources,
  mergedSourceErasureStatements,
  promotionUsageErasureStatement,
} from "./anonymizeMerged"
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
 *   subscriptions, traces of automations and active carts (both also guest ones of the same address) are hard-deleted;
 *   other carts lose their e-mail and addresses;
 * - checkout reservations whose hold ran out with no payment started are released (stock and coupon
 *   usage given back); closed reservation snapshots lose the e-mail, addresses and checkout note
 *   (`anonymizeReservations.ts` lists what stays and why);
 * - reviews stay published but lose the customer link and show an anonymous name; blog comments
 *   under the same address keep their text but lose the e-mail and name;
 * - rows merged into this customer (also through chains) lose their identity the same way
 *   (`anonymizeMerged.ts`);
 * - `consents` (append-only marketing evidence) is untouched; coupon usage rows only lose the e-mail;
 * - links to the orders that were e-mailed without a sign-in stop working;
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
  const mergedSources = await loadMergedSources(db, row.id)

  // The pre-state guard proves the routine ran exactly once: a post-state guard would also match
  // when a concurrent anonymization already set `state = 'anonymized'`, duplicating the audit row.
  // Written as an EXISTS so auditStatement's insert can read it without `customers` in scope.
  const guard = sql`EXISTS (SELECT 1 FROM customers WHERE id = ${row.id}
    AND state <> 'anonymized' AND legal_hold = 0 AND ${reservations.guard})`
  // Every later statement runs only when the guarded update below ran; the customer row is never
  // deleted, so this stays readable through the whole batch.
  const erased = sql`EXISTS (SELECT 1 FROM ${customers} WHERE ${customers.id} = ${row.id}
    AND ${customers.state} = 'anonymized')`
  const gate = (where: SQL) => and(where, erased)

  const stmts = [
    // The audit row goes first, guarded on the pre-state (`guard`): a post-state guard would also
    // match when a concurrent identical anonymization already set the state, writing a phantom row.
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
      guard,
    ),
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
    ...identityErasureStatements(
      db,
      { customerId: row.id, email: row.email, phone: row.phone, userId, userEmail },
      erased,
    ),
    db
      .delete(customerPaymentMethods)
      .where(gate(eq(customerPaymentMethods.customerId, row.id)))
      .toSQL(),
    db
      .delete(customerNotes)
      .where(gate(eq(customerNotes.customerId, row.id)))
      .toSQL(),
    db
      .delete(customerTags)
      .where(gate(eq(customerTags.customerId, row.id)))
      .toSQL(),
    db
      .delete(customerGroupMembers)
      .where(gate(eq(customerGroupMembers.customerId, row.id)))
      .toSQL(),
    db
      .delete(companyMembers)
      .where(gate(eq(companyMembers.customerId, row.id)))
      .toSQL(),
    ...cartErasureStatements(db, row.id, row.email, erased),
    orderLinkErasureStatement(db, row.id, erased),
    ...reservations.statements(erased),
    db
      .delete(customerConsentState)
      .where(gate(eq(customerConsentState.customerId, row.id)))
      .toSQL(),
    db
      .delete(addresses)
      .where(gate(eq(addresses.customerId, row.id)))
      .toSQL(),
    db
      .delete(wishlistItems)
      .where(gate(eq(wishlistItems.customerId, row.id)))
      .toSQL(),
    ...automationErasureStatements(db, row.id, erased),
    whatsappErasureStatement(db, row.id, erased),
    ...telegramErasureStatements(db, row.id, erased),
    reviewAnonymizeStatement(db, row.id, erased),
    // Comments carry no customer link, only the address the author typed.
    db
      .update(blogComments)
      .set({ authorEmail: null, authorName: ANONYMOUS_REVIEWER })
      .where(gate(sql`lower(${blogComments.authorEmail}) = lower(${row.email})`))
      .toSQL(),
    backInStockErasureStatement(db, row.id, row.email, erased),
    promotionUsageErasureStatement(db, row.id, row.email, erased),
    ...(userId === null
      ? []
      : [
          db
            .delete(users)
            .where(gate(eq(users.id, userId)))
            .toSQL(),
        ]),
    ...mergedSourceErasureStatements(db, mergedSources, erased, now),
  ]

  const result = await platform.atomic(stmts)
  const changed = (result[1] ?? 0) > 0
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
