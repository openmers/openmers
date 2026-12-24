import { type SQL, sql } from "drizzle-orm"
import { type Platform, sqlStatement } from "../../platform"

/** The draft `d` picked by `where` replaces goods that already came back. */
export const receivedReturn = (where: SQL) => sql`EXISTS (SELECT 1 FROM "draft_orders" d
  JOIN "returns" r ON r."id" = d."return_id" WHERE r."state" = 'received' AND ${where})`

export async function replacesReceived(p: Pick<Platform, "batch">, id: string): Promise<boolean> {
  const [rows = []] = await p.batch([
    sqlStatement(sql`SELECT ${receivedReturn(sql`d."public_id" = ${id}`)} AS "yes"`),
  ])
  return Number(rows[0]?.yes) === 1
}
