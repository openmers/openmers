import { sql } from "drizzle-orm"
import { type Platform, sqlStatement } from "../../../platform"
import { reindexJob } from "../../catalog"
import { enqueueStatement } from "../../outbox"

/** `reindex` jobs for the products that show the file as a picture or, by its address, in their text. */
export async function reindexShowing(
  p: Pick<Platform, "db" | "batch">,
  file: { id: number; key?: string },
  now: number,
) {
  const inText = file.key
    ? sql`OR p."id" IN (SELECT "product_id" FROM "product_translations"
        WHERE instr("description", ${file.key}) > 0)`
    : sql``
  const [rows = []] = await p.batch([
    sqlStatement(sql`SELECT p."public_id" AS id FROM "products" p WHERE p."deleted_at" IS NULL
      AND (p."id" IN (SELECT "product_id" FROM "product_assets" WHERE "asset_id" = ${file.id}) ${inText})`),
  ])
  return rows.map((row) => enqueueStatement(p.db, reindexJob(String(row.id)), now))
}
