import { productVariants, taxCategories } from "@openmers/db"
import { asc, desc, eq, sql } from "drizzle-orm"
import { createProduct, deleteProduct } from "../catalog"
import { type DraftOrderCtx, DraftOrderError } from "./types"

const SKU = { goods: "CUSTOM-ITEM", service: "CUSTOM-SERVICE" } as const

const find = async (ctx: DraftOrderCtx, sku: string) => {
  const [row] = await ctx.platform.db
    .select({ id: productVariants.id })
    .from(productVariants)
    .where(eq(productVariants.sku, sku))
    // a deleted one still works: only its id is used, the line carries its own name and price
    .orderBy(sql`${productVariants.deletedAt} IS NOT NULL`, desc(productVariants.id))
    .limit(1)
  return row?.id
}

/**
 * Variant an item outside the catalog hangs on, so that orders, shipping and returns treat it like
 * any other line. It belongs to one deleted product, made the first time it is needed.
 */
export async function customItemVariant(ctx: DraftOrderCtx, physical: boolean): Promise<number> {
  const sku = physical ? SKU.goods : SKU.service
  const known = await find(ctx, sku)
  if (known !== undefined) return known
  const [tax] = await ctx.platform.db
    .select({ code: taxCategories.code })
    .from(taxCategories)
    .orderBy(asc(taxCategories.id))
    .limit(1)
  if (!tax) throw new DraftOrderError("CONFLICT", "add a tax category first")
  const variant = (value: string, own: string, fulfillmentType: "physical" | "digital") => ({
    sku: own,
    taxCategoryCode: tax.code,
    trackInventory: false,
    fulfillmentType,
    optionValues: [{ option: "kind", value }],
  })
  try {
    const product = await createProduct(ctx, {
      status: "draft",
      translations: [{ lang: "en", name: "Custom item", slug: "custom-item" }],
      options: [
        {
          code: "kind",
          name: "Kind",
          values: [
            { code: "goods", name: "Goods" },
            { code: "service", name: "Service" },
          ],
        },
      ],
      variants: [
        variant("goods", SKU.goods, "physical"),
        variant("service", SKU.service, "digital"),
      ],
    })
    // only its variants are used, so it stays out of product lists and pickers
    await deleteProduct(ctx, product)
  } catch (error) {
    // someone else made it at the same moment
    const made = await find(ctx, sku)
    if (made === undefined) throw error
    return made
  }
  const made = await find(ctx, sku)
  if (made === undefined) throw new DraftOrderError("CONFLICT", "could not add the item")
  return made
}
