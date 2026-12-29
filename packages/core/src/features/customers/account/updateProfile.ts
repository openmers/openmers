import { customers } from "@openmers/db"
import { and, eq, sql } from "drizzle-orm"
import type { SQLiteUpdateSetSource } from "drizzle-orm/sqlite-core"
import { affected } from "../../../platform"
import { CustomerError, type CustomersCtx } from "../types"
import { asksBirthDate, BIRTH_DATE_FIELD } from "./birthDate"

export type UpdateAccountProfileInput = {
  /** The session's customer id (ownership); never taken from request input. */
  customerId: number
  version: number
  firstName?: string | null
  lastName?: string | null
  /** `YYYY-MM-DD`; only where the shop asks for it. */
  birthDate?: string | null
}

/** Sets the signed-in customer's own name and birthday; `version`-guarded, a blank value is stored as `null`. */
export async function updateAccountProfile(
  ctx: CustomersCtx,
  input: UpdateAccountProfileInput,
): Promise<{ version: number }> {
  const p = ctx.platform
  const patch: SQLiteUpdateSetSource<typeof customers> = {}
  if (input.firstName !== undefined) patch.firstName = input.firstName?.trim() || null
  if (input.lastName !== undefined) patch.lastName = input.lastName?.trim() || null
  if (input.birthDate !== undefined) {
    if (!(await asksBirthDate(p)))
      throw new CustomerError("INVALID_INPUT", "this shop does not ask for the birthday")
    const fields = sql`coalesce(${customers.customFields}, '{}')`
    const at = `$.${BIRTH_DATE_FIELD}`
    patch.customFields = input.birthDate
      ? sql`json_set(${fields}, ${at}, ${input.birthDate})`
      : sql`json_remove(${fields}, ${at})`
  }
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
