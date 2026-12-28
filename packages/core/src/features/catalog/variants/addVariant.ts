import { productTranslations, productVariants, variantOptionValues } from "@openmers/db"
import { eq, sql } from "drizzle-orm"
import { type AtomicStatement, affected, guardedInsertStatement } from "../../../platform"
import { auditStatement } from "../../audit"
import { newPublicId, PUBLIC_ID_PREFIXES } from "../../ids"
import { enqueueStatement } from "../../outbox"
import { withCheckedFields } from "../products/assertExtensionFields"
import { assertHasVariant } from "../products/assertHasVariant"
import { insertVariantFacetValues, resolveFacetValueIds } from "../products/facetValues"
import { resolveSkus } from "../products/resolveSku"
import {
  assertUniqueOptionValues,
  mapWriteError,
  optionIdByCode,
  optionValueIdByCode,
  productExistsGuard,
  productIdByPublicId,
  reindexJob,
  taxCategoryIdByCode,
  variantChannelStatements,
  variantExistsGuard,
  variantIdByPublicId,
} from "../products/statements"
import {
  type AddVariantInput,
  auditActorOf,
  type CatalogCtx,
  CatalogError,
} from "../products/types"
import { backorderStockStatement } from "./backorderStock"
import { goodsFields } from "./goodsFields"
import { assertVariantCombination, combinationFreeGuard } from "./variantCombination"

/**
 * Adds a variant to an existing product: variant + `variant_option_values` + channel assignments + audit +
 * `reindex` job in one `atomic()`. If the product is missing, no statement writes (`NOT_FOUND`). Option values
 * must belong to the product's options; the composite FK is the last gate.
 * The combination must be complete and free: checked by a read first and again as a write condition.
 */
export async function addVariant(
  ctx: CatalogCtx,
  input: AddVariantInput,
): Promise<{ publicId: string; version: number }> {
  const p = ctx.platform
  const [row] = await p.db
    .select({ slug: productTranslations.slug, lang: productTranslations.lang })
    .from(productTranslations)
    .where(eq(productTranslations.productId, productIdByPublicId(input.productPublicId)))
    .orderBy(productTranslations.id)
    .limit(1)
  const [variant] = await resolveSkus(p.db, row?.slug ?? "product", row?.lang ?? "en", [
    await withCheckedFields(p.db, "variant", input.variant),
  ])
  if (!variant) throw new CatalogError("INVALID_INPUT", "variant is required")
  assertHasVariant([variant])
  assertUniqueOptionValues(variant.optionValues)
  const publicId = newPublicId(PUBLIC_ID_PREFIXES.product_variants)
  // Validate before the batch; a new variant has no attached values to keep.
  const facetValueIds =
    variant.facetValues === undefined
      ? null
      : await resolveFacetValueIds(ctx.platform.db, variant.facetValues, ctx.channel.id)
  const entries = variant.optionValues ?? []
  const checkCombination = () =>
    assertVariantCombination(p.db, input.productPublicId, publicId, entries)
  await checkCombination()
  const found = productExistsGuard(input.productPublicId)
  const exists = entries.length
    ? sql`${found} AND ${combinationFreeGuard(input.productPublicId, publicId, entries)}`
    : found
  const variantGuard = variantExistsGuard(publicId)

  const stmts: AtomicStatement[] = [
    guardedInsertStatement(
      productVariants,
      {
        publicId,
        productId: productIdByPublicId(input.productPublicId),
        sku: variant.sku,
        taxCategoryId: taxCategoryIdByCode(variant.taxCategoryCode),
        barcode: variant.barcode ?? null,
        weight: variant.weight ?? null,
        length: variant.length ?? null,
        width: variant.width ?? null,
        height: variant.height ?? null,
        trackInventory:
          !variant.giftCard && (variant.trackInventory ?? variant.fulfillmentType !== "digital"),
        allowBackorder: variant.allowBackorder ?? false,
        backorderFloor: variant.backorderFloor ?? null,
        minOrderQty: variant.minOrderQty ?? null,
        orderMultiple: variant.orderMultiple ?? null,
        fulfillmentType: variant.giftCard ? "digital" : (variant.fulfillmentType ?? "physical"),
        giftCard: variant.giftCard ?? false,
        leadTimeDays: variant.leadTimeDays ?? null,
        ...goodsFields(variant, ctx.channel),
        customFields: variant.customFields ?? null,
        createdAt: ctx.now,
        updatedAt: ctx.now,
      },
      exists,
    ),
  ]
  if (variant.allowBackorder) {
    stmts.push(backorderStockStatement(publicId, ctx.channel.id, ctx.now, variantGuard))
  }
  const variantId = variantIdByPublicId(publicId)
  for (const entry of variant.optionValues ?? []) {
    stmts.push(
      guardedInsertStatement(
        variantOptionValues,
        {
          variantId,
          optionId: optionIdByCode(input.productPublicId, entry.option),
          optionValueId: optionValueIdByCode(input.productPublicId, entry.option, entry.value),
          createdAt: ctx.now,
        },
        variantGuard,
      ),
    )
  }
  stmts.push(...variantChannelStatements(publicId, ctx.channel.id, ctx.now, variantGuard))
  if (facetValueIds?.length) {
    stmts.push(...insertVariantFacetValues(publicId, facetValueIds, ctx.now, variantGuard))
  }
  stmts.push(
    auditStatement(
      p.db,
      {
        actor: auditActorOf(ctx),
        action: "products:write",
        entityType: "product_variant",
        entityPublicId: publicId,
        channelId: ctx.channel.id,
        after: { publicId, product: input.productPublicId, sku: variant.sku },
        requestId: ctx.requestId,
      },
      ctx.now,
      variantGuard,
    ),
    enqueueStatement(p.db, reindexJob(input.productPublicId, ctx.requestId), ctx.now, variantGuard),
  )

  try {
    const result = await p.atomic(stmts)
    if (!affected(result, 0)) {
      // Either the product is gone or another write took the combination after the read.
      await checkCombination()
      throw new CatalogError("NOT_FOUND", "product not found")
    }
  } catch (error) {
    mapWriteError(error)
  }
  return { publicId, version: 0 }
}
