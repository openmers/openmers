import { productVariants } from "@openmers/db"
import { and, inArray, isNull, type SQL } from "drizzle-orm"
import { alias } from "drizzle-orm/sqlite-core"
import type { Platform } from "../../platform"

/** The variant rows a restore would revive; filter them with `revived.*` columns. */
export const revived = alias(productVariants, "revived")

/** Live SKUs are unique (partial index), so a restore must not revive a SKU an active variant now holds. */
export async function skuTaken(
  p: Pick<Platform, "db">,
  revivedWhere: SQL | undefined,
): Promise<boolean> {
  const [hit] = await p.db
    .select({ id: productVariants.id })
    .from(productVariants)
    .where(
      and(
        isNull(productVariants.deletedAt),
        inArray(
          productVariants.sku,
          p.db.select({ sku: revived.sku }).from(revived).where(revivedWhere),
        ),
      ),
    )
    .limit(1)
  return hit !== undefined
}
