import { sql } from "drizzle-orm"
import { chunked, type Platform, sqlStatement } from "../../../platform"
import type { SkuLookup } from "../addMany/buildAddManyResult"

export type ResolvedSku = SkuLookup & { publicId: string; product: unknown; variant: unknown }

const json = (raw: unknown): unknown => {
  if (typeof raw !== "string") return null
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

/**
 * Sku, or public id with `by`, → variants carrying it, with the same filters as a single add (variant and product not
 * deleted, product `active`). `inChannel` mirrors the storefront: both the product and the variant
 * are linked to the channel. One `IN` per chunk (D1 parameter cap), all in one batch round trip.
 */
export async function resolveSkus(
  platform: Pick<Platform, "batch">,
  channelId: number,
  skus: readonly string[],
  by: "sku" | "public_id" = "sku",
): Promise<Map<string, ResolvedSku[]>> {
  const out = new Map<string, ResolvedSku[]>()
  const unique = [...new Set(skus)]
  if (unique.length === 0) return out
  const queries = chunked(unique).map((chunk) => {
    const list = sql.join(
      chunk.map((sku) => sql`${sku}`),
      sql`, `,
    )
    return sqlStatement(sql`SELECT v."id", v."public_id", v."sku",
        v."personalization" AS vp, p."personalization" AS pp,
        (EXISTS (SELECT 1 FROM "product_channels" pc
            WHERE pc."product_id" = p."id" AND pc."channel_id" = ${channelId})
          AND EXISTS (SELECT 1 FROM "variant_channels" vc
            WHERE vc."variant_id" = v."id" AND vc."channel_id" = ${channelId})) AS "in_channel"
      FROM "product_variants" v JOIN "products" p ON p."id" = v."product_id"
      WHERE v.${sql.identifier(by)} IN (${list}) AND v."deleted_at" IS NULL
        AND p."deleted_at" IS NULL AND p."status" = 'active'`)
  })
  for (const rows of await platform.batch(queries)) {
    for (const r of rows) {
      const sku = String(r[by])
      const found = out.get(sku) ?? []
      found.push({
        variantId: Number(r.id),
        publicId: String(r.public_id),
        inChannel: Number(r.in_channel) === 1,
        product: json(r.pp),
        variant: json(r.vp),
      })
      out.set(sku, found)
    }
  }
  return out
}
