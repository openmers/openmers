import { outbox } from "@openmers/db"
import { type SQL, sql } from "drizzle-orm"
import { type SetPart, setPartsJsonSql } from "../../../lib/setParts"
import {
  type AtomicStatement,
  guardedInsertStatement,
  type Platform,
  sqlStatement,
} from "../../../platform"
import { rowEventId } from "../../ids/rowPublicId"
import { outboxValues } from "../../outbox/enqueueStatement"
import { reindexJob } from "../products/statements"

export type VariantComponent = { variantId: string; sku: string; name: string; quantity: number }

/** What the product's sets contain, by variant public id; variants that are no set are left out. */
export async function loadVariantComponents(
  p: Pick<Platform, "batch">,
  productId: number,
  lang: string,
): Promise<Map<string, VariantComponent[]>> {
  const [rows = []] = await p.batch([
    sqlStatement(sql`SELECT v."public_id", ${setPartsJsonSql(sql`v."id"`, lang)} AS "parts",
        (SELECT json_group_array(b."public_id") FROM (SELECT * FROM "variant_components"
          WHERE "variant_id" = v."id" ORDER BY "position") x
          JOIN "product_variants" b ON b."id" = x."component_id") AS "ids"
      FROM "product_variants" v WHERE v."product_id" = ${productId} AND v."deleted_at" IS NULL
        AND EXISTS (SELECT 1 FROM "variant_components" x WHERE x."variant_id" = v."id")`),
  ])
  return new Map(
    rows.map((row) => {
      const ids = JSON.parse(String(row.ids)) as string[]
      const parts = JSON.parse(String(row.parts)) as SetPart[]
      return [
        String(row.public_id),
        parts.map(({ sku, name, quantity }, i) => ({
          variantId: ids[i] ?? "",
          sku,
          name,
          quantity,
        })),
      ]
    }),
  )
}

/** Rebuilds the products whose sets contain a variant `match` picks: what they can sell changed. */
export function reindexSetsStatement(
  match: (variant: SQL) => SQL,
  now: number,
  guard: SQL,
  requestId?: string,
): AtomicStatement {
  const product = sql`q."public_id"`
  const stmt = guardedInsertStatement(
    outbox,
    {
      ...outboxValues(reindexJob("", requestId), now),
      publicId: rowEventId(),
      payload: sql`json_object('product', ${product})`,
      dedupeKey: sql`'product:' || ${product}`,
    },
    guard,
    sql`(SELECT DISTINCT p."public_id" FROM "variant_components" x
      JOIN "product_variants" b ON b."id" = x."component_id"
      JOIN "product_variants" v ON v."id" = x."variant_id" AND v."deleted_at" IS NULL
      JOIN "products" p ON p."id" = v."product_id" WHERE ${match(sql`b`)}) q`,
  )
  return { ...stmt, sql: `${stmt.sql} on conflict do nothing` }
}
