import { customers } from "@openmers/db"
import { and, eq, sql } from "drizzle-orm"
import { affected } from "../../../platform"
import { CustomerError, type CustomersCtx } from "../types"

export type UpdateAccountProfileInput = {
  /** The session's customer id (ownership); never taken from request input. */
  customerId: number
  version: number
  firstName?: string | null
  lastName?: string | null
}

/** Sets the signed-in customer's own name; `version`-guarded, a blank value is stored as `null`. */
export async function updateAccountProfile(
  ctx: CustomersCtx,
  input: UpdateAccountProfileInput,
): Promise<{ version: number }> {
  const p = ctx.platform
  const patch: Partial<typeof customers.$inferInsert> = {}
  if (input.firstName !== undefined) patch.firstName = input.firstName?.trim() || null
  if (input.lastName !== undefined) patch.lastName = input.lastName?.trim() || null
  const result = await p.atomic([
    p.db
      .update(customers)
      .set({
        ...patch,
        version: sql`${customers.version} + 1`,
        updatedAt: ctx.now,
      })
      .where(and(eq(customers.id, input.customerId), eq(customers.version, input.version)))
      .toSQL(),
  ])
  if (!affected(result, 0)) {
    throw new CustomerError("CONFLICT", "version conflict: the customer changed")
  }
  return { version: input.version + 1 }
}
