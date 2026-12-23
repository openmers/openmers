import { products, productTranslations, productVariants } from "@openmers/db"
import { eq, sql } from "drizzle-orm"
import type { Db } from "../../../platform"
import type { RuleFacts } from "./ruleConditions"

/** What rule conditions compare, per variant id of the product. */
export async function loadRuleFacts(db: Db, productId: number): Promise<Map<number, RuleFacts>> {
  const names = await db
    .select({ name: productTranslations.name })
    .from(productTranslations)
    .where(eq(productTranslations.productId, productId))
  const rows = await db
    .select({
      id: productVariants.id,
      sku: productVariants.sku,
      vendor: products.vendor,
      type: products.productType,
      tags: products.tags,
      price: sql<number | null>`(SELECT pr.amount FROM channels c
        JOIN prices pr ON pr.price_list_id = c.default_price_list_id
        WHERE c.is_default = 1 AND pr.variant_id = ${productVariants.id}
        ORDER BY pr.min_qty LIMIT 1)`,
    })
    .from(productVariants)
    .innerJoin(products, eq(products.id, productVariants.productId))
    .where(eq(productVariants.productId, productId))
  return new Map(
    rows.map(({ id, tags, ...row }) => [
      id,
      { ...row, tags: tags ?? [], name: names.map((entry) => entry.name) },
    ]),
  )
}
