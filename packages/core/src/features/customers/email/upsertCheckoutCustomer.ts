import { customerChannels, customers } from "@openmers/db"
import { eq, sql } from "drizzle-orm"
import type { AtomicStatement } from "../../../platform"
import { insertWithPublicId } from "../../ids"
import { resolveMergeTarget } from "../merge/resolveMergeTarget"
import type { CustomersCtx } from "../types"
import { normalizeEmail } from "./normalizeEmail"

export type UpsertCheckoutCustomerInput = {
  email: string
  channelId: number
  firstName?: string | null
  lastName?: string | null
  phone?: string | null
  locale?: string | null
}

export type NewCustomerSource = "checkout" | "admin"

/**
 * The customer row plus its channel link, shared by every create path. A checkout upsert keeps an
 * existing row (`ON CONFLICT DO NOTHING`); an admin create lets the `email_normalized` unique index fail.
 */
export function newCustomerStatements(
  ctx: CustomersCtx,
  publicId: string,
  input: UpsertCheckoutCustomerInput,
  source: NewCustomerSource,
  createdBy: number | null = null,
): AtomicStatement[] {
  const p = ctx.platform
  const emailNormalized = normalizeEmail(input.email)
  const customerId = sql`(SELECT ${customers.id} FROM ${customers} WHERE ${customers.emailNormalized} = ${emailNormalized})`
  const insert = p.db.insert(customers).values({
    publicId,
    email: input.email.trim(),
    emailNormalized,
    firstName: input.firstName ?? null,
    lastName: input.lastName ?? null,
    phone: input.phone ?? null,
    locale: input.locale ?? null,
    source,
    createdBy,
    createdAt: ctx.now,
    updatedAt: ctx.now,
  })
  return [
    (source === "checkout"
      ? insert.onConflictDoNothing({ target: customers.emailNormalized })
      : insert
    ).toSQL(),
    p.db
      .insert(customerChannels)
      .values({ customerId, channelId: input.channelId, createdAt: ctx.now })
      .onConflictDoNothing()
      .toSQL(),
  ]
}

export type UpsertCheckoutCustomerResult = {
  customerId: number
  publicId: string
  created: boolean
}

/**
 * Guest checkout (11-musteriler §3): finds the customer by `email_normalized`, otherwise creates a guest row
 * (`user_id` empty, `source = checkout`). An existing row is **never** changed: without login, checkout does
 * not touch the profile or the address book (the order keeps its own address snapshot). Marketplace
 * customers are written by their own import path with `source = marketplace`; this function never creates them.
 * The unique index on `email_normalized` decides races (`ON CONFLICT DO NOTHING`, then read). A row merged
 * away keeps its email, so the order goes to the row it was merged into (also through chains).
 */
export async function upsertCheckoutCustomer(
  ctx: CustomersCtx,
  input: UpsertCheckoutCustomerInput,
): Promise<UpsertCheckoutCustomerResult> {
  const p = ctx.platform
  const emailNormalized = normalizeEmail(input.email)
  const generated = await insertWithPublicId(
    p,
    (publicId) => newCustomerStatements(ctx, publicId, input, "checkout"),
    { prefix: "cus_" },
  )
  const [row] = await p.db
    .select({ id: customers.id, publicId: customers.publicId, mergedInto: customers.mergedInto })
    .from(customers)
    .where(eq(customers.emailNormalized, emailNormalized))
    .limit(1)
  if (!row) throw new Error("checkout customer row missing after upsert")
  if (row.mergedInto !== null) {
    const target = await resolveMergeTarget(p.db, row.id)
    if (!target || target.state === "anonymized") {
      throw new Error("checkout customer merged into a missing or erased customer")
    }
    await p.atomic([
      p.db
        .insert(customerChannels)
        .values({ customerId: target.id, channelId: input.channelId, createdAt: ctx.now })
        .onConflictDoNothing()
        .toSQL(),
    ])
    return { customerId: target.id, publicId: target.publicId, created: false }
  }
  return { customerId: row.id, publicId: row.publicId, created: row.publicId === generated }
}
