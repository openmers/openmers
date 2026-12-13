import { RpcError } from "@openmers/contract"
import { type CompiledScope, withScope } from "@openmers/core"
import { customers } from "@openmers/db"
import { eq } from "drizzle-orm"
import type { ApiContext } from "../../rpc/base"
import { adminScope, type Procedure, recordDenial } from "../accessScope"

type Context = Pick<ApiContext, "admin" | "apiKey" | "platform">

/** The admin's `customers` record policy (allow-all without one). */
export const customerScope = (context: Context) => adminScope(context, "customers")

/** Whether the policy lets the customer through; an unknown customer is left to the core call. */
async function inScope(context: Context, scope: CompiledScope, id: string): Promise<boolean> {
  if (scope.kind === "allowAll") return true
  const rows = await context.platform.db
    .select({ id: customers.id })
    .from(customers)
    .where(withScope(scope, { table: customers, where: eq(customers.publicId, id) }).where)
  return rows.length > 0
}

/**
 * `null` when the admin may act on the customer. Outside the record policy is `NOT_FOUND`; a write
 * also needs the permission in every channel the customer is linked to, since a customer shared by
 * several channels is one record (`FORBIDDEN` otherwise). Reads stay request-channel visible.
 */
export async function customerDenial(
  context: Context,
  procedure: Procedure,
  id: string,
  scope?: CompiledScope,
): Promise<"NOT_FOUND" | "FORBIDDEN" | null> {
  if (!(await inScope(context, scope ?? (await customerScope(context)), id))) return "NOT_FOUND"
  return recordDenial(context, procedure, "customers", id)
}

/** `customerDenial` as a gate for each id, with a readable message for a shared customer. */
export async function assertCustomerAccess(
  context: Context,
  procedure: Procedure,
  ...ids: string[]
): Promise<void> {
  const scope = await customerScope(context)
  for (const id of ids) {
    const denial = await customerDenial(context, procedure, id, scope)
    if (denial === "FORBIDDEN") {
      throw new RpcError("FORBIDDEN", {
        message: "customer also belongs to channels you cannot manage",
      })
    }
    if (denial) throw new RpcError(denial)
  }
}

/** The record policy as a condition on `customers`, `undefined` without one. */
export const customerCondition = (scope: CompiledScope) =>
  withScope(scope, { table: customers }).where
