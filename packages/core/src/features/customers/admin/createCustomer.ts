import { customers } from "@openmers/db"
import { and, eq, type SQL, sql } from "drizzle-orm"
import { type AtomicStatement, guardedInsertStatement } from "../../../platform"
import { auditStatement } from "../../audit"
import { insertWithPublicId } from "../../ids"
import { auditActorOf } from "../account/auditActor"
import {
  newCustomerStatements,
  type UpsertCheckoutCustomerInput,
} from "../email/upsertCheckoutCustomer"
import { type CustomerAdminCtx, CustomerError } from "../types"

export type CreateAdminCustomerInput = UpsertCheckoutCustomerInput

// The create is one `atomic()` without an interactive transaction, so the caller's record policy is
// checked by the last statement: out of policy it inserts a customer with a NULL `public_id`, the NOT
// NULL failure rolls the batch back and the error reads as `FORBIDDEN`.
function scopeGuardStatement(publicId: string, scope: SQL, now: number): AtomicStatement {
  const where = and(eq(customers.publicId, publicId), scope)
  return guardedInsertStatement(
    customers,
    {
      publicId: sql`NULL`,
      email: "",
      emailNormalized: "",
      source: "admin",
      createdAt: now,
      updatedAt: now,
    },
    sql`NOT EXISTS (SELECT 1 FROM ${customers} WHERE ${where})`,
  )
}

function mapWriteError(error: unknown): never {
  const message = error instanceof Error ? error.message : String(error)
  if (/UNIQUE/i.test(message) && /customers\.email_normalized/i.test(message)) {
    throw new CustomerError("CONFLICT", "a customer with this email already exists")
  }
  if (/NOT NULL/i.test(message) && /customers\.public_id/i.test(message)) {
    throw new CustomerError("FORBIDDEN", "the customer would be outside your access policy")
  }
  throw error
}

/**
 * Admin-created customer (`source = admin`) linked to the request channel: no account, password or
 * invite, and no marketing consent is recorded. The e-mail must be new (`CONFLICT` otherwise). `scope`
 * is the caller's record policy; a customer outside it is refused with `FORBIDDEN`. Audited without PII.
 */
export async function createAdminCustomer(
  ctx: CustomerAdminCtx,
  input: CreateAdminCustomerInput,
  scope?: SQL,
): Promise<{ publicId: string }> {
  try {
    // Audit pointer only: the admin account that created the row; API-key/agent actors stay null.
    const createdBy = ctx.actor.type === "admin" ? (ctx.actor.id ?? null) : null
    const publicId = await insertWithPublicId(
      ctx.platform,
      (id) => [
        ...newCustomerStatements(ctx, id, input, "admin", createdBy),
        auditStatement(
          ctx.platform.db,
          {
            actor: auditActorOf(ctx.actor),
            action: "customers:create",
            entityType: "customer",
            entityPublicId: id,
            channelId: input.channelId,
            after: { source: "admin" },
            requestId: ctx.requestId,
          },
          ctx.now,
        ),
        ...(scope ? [scopeGuardStatement(id, scope, ctx.now)] : []),
      ],
      { prefix: "cus_" },
    )
    return { publicId }
  } catch (error) {
    mapWriteError(error)
  }
}
