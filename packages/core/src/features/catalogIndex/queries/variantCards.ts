import { sql } from "drizzle-orm"
import { parseJsonOr } from "../../../lib/json"
import { type Platform, sqlStatement } from "../../../platform"
import type { StoredImage } from "../../media"

/** What a cart line links to and shows: the product page's slug and the variant's first image. */
export type VariantCard = { slug: string; image: StoredImage | null }

/** Cards of the given variants as the shop shows them; one that left the shop has none. */
export async function variantCards(
  p: Pick<Platform, "batch">,
  input: { channelId: number; lang: string; variantPublicIds: readonly string[] },
): Promise<Map<string, VariantCard>> {
  if (input.variantPublicIds.length === 0) return new Map()
  const [rows = []] = await p.batch([
    sqlStatement(sql`SELECT v."public_id", pv."slug",
        (SELECT json_extract(e."value", '$.images[0]') FROM json_each(pv."data", '$.variants') e
          WHERE json_extract(e."value", '$.id') = v."public_id") AS image
      FROM "product_variants" v
      JOIN "product_view" pv ON pv."product_id" = v."product_id"
        AND pv."channel_id" = ${input.channelId} AND pv."lang" = ${input.lang}
      WHERE v."public_id" IN
        (SELECT "value" FROM json_each(${JSON.stringify(input.variantPublicIds)}))`),
  ])
  return new Map(
    rows.map((row) => [
      String(row.public_id),
      { slug: String(row.slug), image: parseJsonOr<StoredImage | null>(String(row.image), null) },
    ]),
  )
}
