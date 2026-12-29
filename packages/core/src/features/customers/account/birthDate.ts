import { fieldDefinitions } from "@openmers/db"
import { and, eq } from "drizzle-orm"
import type { Platform } from "../../../platform"

/** Customer field the birthday is kept in; the shop has it once an automation needs it. */
export const BIRTH_DATE_FIELD = "birth_date"

/** Whether the account page asks for the birthday. */
export async function asksBirthDate(p: Pick<Platform, "db">): Promise<boolean> {
  const [field] = await p.db
    .select({ id: fieldDefinitions.id })
    .from(fieldDefinitions)
    .where(and(eq(fieldDefinitions.entity, "customer"), eq(fieldDefinitions.key, BIRTH_DATE_FIELD)))
    .limit(1)
  return field !== undefined
}
