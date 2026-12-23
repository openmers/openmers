import { products } from "@openmers/db"
import { and, eq, isNull, sql } from "drizzle-orm"
import { affected, sqlStatement } from "../../../platform"
import { auditStatement } from "../../audit"
import { enqueueStatement } from "../../outbox"
import { addVariant } from "../variants/addVariant"
import { getProduct } from "./queries/getProduct"
import { MAX_MISSING_VARIANTS, planOptions } from "./setOptionsPlan"
import { removalStatements, upsertStatements } from "./setOptionsStatements"
import {
  classifyProductMiss,
  mapWriteError,
  productVersionGuard,
  reindexJob,
  variantIdByPublicId,
} from "./statements"
import { auditActorOf, type CatalogCtx, CatalogError, type ProductOptionInput } from "./types"

export type SetProductOptionsInput = {
  publicId: string
  version: number
  /** The whole list, in order; an option or value is recognised by its code. */
  options: ProductOptionInput[]
  /** Also create a variant for every combination none carries, priced like the first variant. */
  createMissing?: boolean
}

/**
 * Replaces a product's options in one `atomic()`, conditional on the version like `updateProduct`.
 * The missing variants follow one by one: a failure there leaves valid variants, and running the
 * call again creates the rest.
 */
export async function setProductOptions(
  ctx: CatalogCtx,
  input: SetProductOptionsInput,
): Promise<{ publicId: string; version: number; created: number }> {
  const p = ctx.platform
  const { publicId } = input
  const product = await getProduct(ctx, publicId)
  if (!product) throw new CatalogError("NOT_FOUND", "product not found")
  if (product.version !== input.version) await classifyProductMiss(p.db, publicId)
  const missing = planOptions(product, input.options)
  if (input.createMissing && missing.length > MAX_MISSING_VARIANTS) {
    throw new CatalogError(
      "INVALID_INPUT",
      `${missing.length} new variants; ${MAX_MISSING_VARIANTS} is the most at once`,
    )
  }

  const guard = productVersionGuard(publicId, input.version)
  const target = { publicId, now: ctx.now, guard }
  const next = input.version + 1
  const stmts = [
    ...removalStatements(target, product.options, input.options),
    ...upsertStatements(target, product.options, input.options),
    auditStatement(
      p.db,
      {
        actor: auditActorOf(ctx),
        action: "products:write",
        entityType: "product",
        entityPublicId: publicId,
        channelId: ctx.channel.id,
        after: { publicId, version: next, options: input.options.map((option) => option.code) },
        requestId: ctx.requestId,
      },
      ctx.now,
      guard,
    ),
    enqueueStatement(p.db, reindexJob(publicId, ctx.requestId), ctx.now, guard),
    // last: it ends the version every write above depends on
    p.db
      .update(products)
      .set({ version: sql`${products.version} + 1`, updatedAt: ctx.now })
      .where(
        and(
          eq(products.publicId, publicId),
          eq(products.version, input.version),
          isNull(products.deletedAt),
        ),
      )
      .toSQL(),
  ]
  try {
    const result = await p.atomic(stmts)
    if (!affected(result, stmts.length - 1)) await classifyProductMiss(p.db, publicId)
  } catch (error) {
    mapWriteError(error)
  }

  const first = product.variants[0]
  if (!input.createMissing || !first) return { publicId, version: next, created: 0 }
  for (const optionValues of missing) {
    const added = await addVariant(ctx, {
      productPublicId: publicId,
      variant: {
        taxCategoryCode: first.taxCategoryCode,
        weight: first.weight,
        length: first.length,
        width: first.width,
        height: first.height,
        trackInventory: first.trackInventory,
        allowBackorder: first.allowBackorder,
        backorderFloor: first.backorderFloor,
        minOrderQty: first.minOrderQty,
        orderMultiple: first.orderMultiple,
        fulfillmentType: first.fulfillmentType,
        giftCard: first.giftCard,
        leadTimeDays: first.leadTimeDays,
        // the new variant is stamped with this channel's currency
        cost: first.costCurrency === ctx.channel.defaultCurrency ? first.cost : null,
        originCountry: first.originCountry,
        hsCode: first.hsCode,
        unitMeasure: first.unitMeasure,
        optionValues,
      },
    })
    await p.atomic([
      sqlStatement(sql`INSERT INTO prices
          (price_list_id, variant_id, min_qty, amount, compare_at_amount, currency, created_at, updated_at)
        SELECT price_list_id, ${variantIdByPublicId(added.publicId)}, min_qty, amount,
          compare_at_amount, currency, ${ctx.now}, ${ctx.now}
        FROM prices WHERE variant_id = ${variantIdByPublicId(first.publicId)}`),
      enqueueStatement(p.db, reindexJob(publicId, ctx.requestId), ctx.now),
    ])
  }
  return { publicId, version: next, created: missing.length }
}
