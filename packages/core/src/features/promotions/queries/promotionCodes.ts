import { sql } from "drizzle-orm"
import { type Platform, sqlStatement } from "../../../platform"

/** One-time codes are stored and compared in this form. */
export const oneTimeCode = (code: string): string => code.trim().toUpperCase()

/** Whether the code `c` has not run out. */
export const codeHoldsSql = sql`(c."expires_at" IS NULL OR c."expires_at" > unixepoch() * 1000)`

/** The promotion an unspent one-time code belongs to; `null` for an unknown or spent one. */
export async function promotionOfCode(
  p: Pick<Platform, "batch">,
  code: string,
): Promise<number | null> {
  const [rows = []] = await p.batch([
    sqlStatement(sql`SELECT "promotion_id" FROM "promotion_codes" c WHERE c."code" = ${oneTimeCode(code)} AND ${codeHoldsSql}
      AND NOT EXISTS (SELECT 1 FROM "promotion_usage" u WHERE u."code_id" = c."id")`),
  ])
  return rows[0] ? Number(rows[0].promotion_id) : null
}
