import { products } from "@openmers/db"
import type { AtomicStatement } from "../../../platform"
import { auditStatement } from "../../audit"
import { insertWithPublicId, newPublicId, PUBLIC_ID_PREFIXES } from "../../ids"
import { enqueueStatement } from "../../outbox"
import { withCheckedFields } from "./assertExtensionFields"
import { assertHasVariant } from "./assertHasVariant"
import { assertOptionCombinations } from "./assertOptionCombinations"
import { optionRows, translationRows, variantRows } from "./createProductRows"
import {
  insertProductFacetValues,
  insertVariantFacetValues,
  resolveOptionalFacetValueIds,
} from "./facetValues"
import { resolveSkus } from "./resolveSku"
import { resolveCreateTranslations } from "./resolveSlug"
import { type ProductScope, scopeGuardStatement } from "./scopeGuard"
import {
  assertUniqueLangs,
  assertUniqueOptionValues,
  mapWriteError,
  productChannelStatements,
  productIdByPublicId,
  reindexJob,
  variantChannelStatements,
} from "./statements"
import { auditActorOf, type CatalogCtx, type CreateProductInput } from "./types"

/**
 * New product in one `atomic()`: product, translations, options, variants, channels, audit, reindex.
 * Price and stock are not written: the variant is born without price/stock (items 16/17).
 */
export async function createProduct(
  ctx: CatalogCtx,
  input: CreateProductInput,
  scope?: ProductScope,
): Promise<{ publicId: string; version: number }> {
  const p = ctx.platform
  if (input.variants.length === 0) assertHasVariant([])
  assertUniqueLangs(input.translations)
  const { customFields } = await withCheckedFields(p.db, "product", input)
  const options = input.options ?? []
  assertOptionCombinations(options, input.variants)
  for (const variant of input.variants) assertUniqueOptionValues(variant.optionValues)
  // Validate all facet values before any write; a new product has no attached values to keep.
  const productFacetValueIds = await resolveOptionalFacetValueIds(
    p.db,
    input.facetValues,
    ctx.channel.id,
  )
  // Manual slugs are normalized; missing ones are generated from the name with a suffix.
  const translations = await resolveCreateTranslations(p.db, input.translations)
  const main = translations[0]
  const variants = await resolveSkus(
    p.db,
    main?.slug ?? "product",
    main?.lang ?? "en",
    await Promise.all(input.variants.map((v) => withCheckedFields(p.db, "variant", v))),
  )
  assertHasVariant(variants)
  const variantFacetValueIds = await Promise.all(
    input.variants.map((v) => resolveOptionalFacetValueIds(p.db, v.facetValues, ctx.channel.id)),
  )

  const build = (productPublicId: string): AtomicStatement[] => {
    const variantIds = variants.map(() => newPublicId(PUBLIC_ID_PREFIXES.product_variants))
    const productId = productIdByPublicId(productPublicId)
    const stmts: AtomicStatement[] = [
      p.db
        .insert(products)
        .values({
          publicId: productPublicId,
          status: input.status ?? "draft",
          publishAt: (input.status ?? "draft") === "draft" ? (input.publishAt ?? null) : null,
          robots: input.robots ?? null,
          vendor: input.vendor ?? null,
          productType: input.productType ?? null,
          googleCategory: input.googleCategory ?? null,
          tags: input.tags ?? null,
          personalization: input.personalization ?? null,
          withdrawalExemptKind: input.withdrawalExemptKind ?? null,
          customFields: customFields ?? null,
          metadata: input.metadata ?? null,
          privateMetadata: input.privateMetadata ?? null,
          version: 0,
          createdAt: ctx.now,
          updatedAt: ctx.now,
        })
        .toSQL(),
    ]
    const rows = { db: p.db, now: ctx.now, productId, productPublicId, channel: ctx.channel }
    stmts.push(...translationRows(rows, translations), ...optionRows(rows, options, translations))

    variants.forEach((variant, vi) => {
      const variantPublicId = variantIds[vi] as string
      stmts.push(...variantRows(rows, variant, variantPublicId))
      stmts.push(...variantChannelStatements(variantPublicId, ctx.channel.id, ctx.now))
      const facetValueIds = variantFacetValueIds[vi]
      if (facetValueIds?.length) {
        stmts.push(...insertVariantFacetValues(variantPublicId, facetValueIds, ctx.now))
      }
    })

    stmts.push(...productChannelStatements(productPublicId, ctx.channel.id, ctx.now))
    if (productFacetValueIds?.length) {
      stmts.push(...insertProductFacetValues(productPublicId, productFacetValueIds, ctx.now))
    }
    stmts.push(
      auditStatement(
        p.db,
        {
          actor: auditActorOf(ctx),
          action: "products:write",
          entityType: "product",
          entityPublicId: productPublicId,
          channelId: ctx.channel.id,
          after: {
            publicId: productPublicId,
            variants: variantIds,
            langs: translations.map((t) => t.lang),
          },
          requestId: ctx.requestId,
        },
        ctx.now,
      ),
    )
    stmts.push(enqueueStatement(p.db, reindexJob(productPublicId, ctx.requestId), ctx.now))
    if (scope) stmts.push(scopeGuardStatement(productPublicId, scope, ctx.now))
    return stmts
  }

  try {
    if (input.publicId) {
      await p.atomic(build(input.publicId))
      return { publicId: input.publicId, version: 0 }
    }
    const publicId = await insertWithPublicId(p, build, { prefix: PUBLIC_ID_PREFIXES.products })
    return { publicId, version: 0 }
  } catch (error) {
    mapWriteError(error)
  }
}
