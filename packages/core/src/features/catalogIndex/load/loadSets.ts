import { channels, productVariants } from "@openmers/db"
import { and, eq, isNull, sql } from "drizzle-orm"
import { optionSuffixSql } from "../../../lib/optionSuffixSql"
import { setSellableSql } from "../../../lib/setParts"
import { type Db, inChunks } from "../../../platform"
import type { ProductSource, SourceVariant } from "../build/types"

type Available = ProductSource["available"]

/** The product's sets: what each can sell per channel and the names of what is inside. */
export async function loadSets(db: Db, channelIds: number[], productId: number) {
  const contents = new Map<number, SourceVariant["contents"]>()
  const rows = await db.all<Record<string, unknown>>(sql`SELECT x."variant_id", x."component_id",
      x."quantity", b."sku", t."lang", t."name" || ${optionSuffixSql(sql`t."lang"`, sql`b."id"`)} AS "name"
    FROM "variant_components" x JOIN "product_variants" v ON v."id" = x."variant_id"
    JOIN "product_variants" b ON b."id" = x."component_id"
    LEFT JOIN "product_translations" t ON t."product_id" = b."product_id" AND t."channel_id" IS NULL
    WHERE v."product_id" = ${productId} AND v."deleted_at" IS NULL
    ORDER BY x."variant_id", x."position", t."id"`)
  const byPart = new Map<string, { names: Record<string, string> }>()
  for (const row of rows) {
    const key = `${row.variant_id}:${row.component_id}`
    let part = byPart.get(key)
    if (!part) {
      const created = { quantity: Number(row.quantity), code: String(row.sku), names: {} }
      const id = Number(row.variant_id)
      contents.set(id, [...(contents.get(id) ?? []), created])
      byPart.set(key, created)
      part = created
    }
    if (row.lang != null) part.names[String(row.lang)] = String(row.name)
  }
  if (contents.size === 0) return { contents, sellable: [] }
  const amount = setSellableSql(sql`${productVariants.id}`, sql`${channels.id}`, true)
  const sellable = await inChunks(channelIds, (chunk) =>
    db
      .select({
        variantId: productVariants.id,
        channelId: channels.id,
        sellable: sql<number | null>`${amount}`,
      })
      .from(productVariants)
      .innerJoin(channels, sql`${channels.id} IN ${chunk}`)
      .where(and(eq(productVariants.productId, productId), isNull(productVariants.deletedAt))),
  )
  return { contents, sellable: sellable.filter((row) => row.sellable !== null) }
}

/** A set has no stock rows; what it can sell takes their place. */
export function withSets(
  available: Available,
  sets: readonly { variantId: number; channelId: number; sellable: number | null }[],
): Available {
  const out: Record<number, Record<number, number>> = { ...available }
  for (const set of sets) {
    out[set.channelId] = { ...out[set.channelId], [set.variantId]: Number(set.sellable) }
  }
  return out
}
