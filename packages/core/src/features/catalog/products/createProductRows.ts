import {
  optionValues,
  optionValueTranslations,
  productOptions,
  productOptionTranslations,
  productTranslations,
  productVariants,
  variantOptionValues,
} from "@openmers/db"
import type { SQL } from "drizzle-orm"
import type { AtomicStatement, Db } from "../../../platform"
import type { resolveCreateTranslations } from "./resolveSlug"
import {
  optionIdByCode,
  optionValueIdByCode,
  taxCategoryIdByCode,
  variantIdByPublicId,
} from "./statements"
import type { CreateProductInput } from "./types"

type Translations = Awaited<ReturnType<typeof resolveCreateTranslations>>
type Options = NonNullable<CreateProductInput["options"]>
type Variant = CreateProductInput["variants"][number] & { sku: string }
type Rows = { db: Db; now: number; productId: SQL; productPublicId: string }

/** One `product_translations` row per resolved translation. */
export function translationRows(
  { db, now, productId }: Rows,
  translations: Translations,
): AtomicStatement[] {
  const stmts: AtomicStatement[] = []
  for (const translation of translations) {
    stmts.push(
      db
        .insert(productTranslations)
        .values({
          productId: productId,
          lang: translation.lang,
          name: translation.name,
          slug: translation.slug,
          description: translation.description ?? null,
          seoTitle: translation.seoTitle ?? null,
          seoDescription: translation.seoDescription ?? null,
          createdAt: now,
          updatedAt: now,
        })
        .toSQL(),
    )
  }
  return stmts
}

/** Options and their values, each with a translation row per product language. */
export function optionRows(
  { db, now, productId, productPublicId }: Rows,
  options: Options,
  translations: Translations,
): AtomicStatement[] {
  const stmts: AtomicStatement[] = []
  options.forEach((option, oi) => {
    stmts.push(
      db
        .insert(productOptions)
        .values({
          productId: productId,
          code: option.code,
          position: option.position ?? oi,
          createdAt: now,
          updatedAt: now,
        })
        .toSQL(),
    )
    const optionId = optionIdByCode(productPublicId, option.code)
    for (const translation of translations) {
      stmts.push(
        db
          .insert(productOptionTranslations)
          .values({
            optionId: optionId,
            lang: translation.lang,
            name: option.name,
            createdAt: now,
            updatedAt: now,
          })
          .toSQL(),
      )
    }
    option.values.forEach((value, vi) => {
      stmts.push(
        db
          .insert(optionValues)
          .values({
            optionId: optionId,
            code: value.code,
            position: value.position ?? vi,
            createdAt: now,
            updatedAt: now,
          })
          .toSQL(),
      )
      const valueId = optionValueIdByCode(productPublicId, option.code, value.code)
      for (const translation of translations) {
        stmts.push(
          db
            .insert(optionValueTranslations)
            .values({
              optionValueId: valueId,
              lang: translation.lang,
              name: value.name,
              createdAt: now,
              updatedAt: now,
            })
            .toSQL(),
        )
      }
    })
  })
  return stmts
}

/** The variant row and its option-value links. */
export function variantRows(
  { db, now, productId, productPublicId }: Rows,
  variant: Variant,
  variantPublicId: string,
): AtomicStatement[] {
  const stmts: AtomicStatement[] = []
  stmts.push(
    db
      .insert(productVariants)
      .values({
        publicId: variantPublicId,
        productId: productId,
        sku: variant.sku,
        taxCategoryId: taxCategoryIdByCode(variant.taxCategoryCode),
        barcode: variant.barcode ?? null,
        weight: variant.weight ?? null,
        length: variant.length ?? null,
        width: variant.width ?? null,
        height: variant.height ?? null,
        trackInventory: variant.trackInventory ?? variant.fulfillmentType !== "digital",
        allowBackorder: variant.allowBackorder ?? false,
        backorderFloor: variant.backorderFloor ?? null,
        minOrderQty: variant.minOrderQty ?? null,
        orderMultiple: variant.orderMultiple ?? null,
        fulfillmentType: variant.fulfillmentType ?? "physical",
        leadTimeDays: variant.leadTimeDays ?? null,
        createdAt: now,
        updatedAt: now,
      })
      .toSQL(),
  )
  const variantId = variantIdByPublicId(variantPublicId)
  for (const entry of variant.optionValues ?? []) {
    stmts.push(
      db
        .insert(variantOptionValues)
        .values({
          variantId: variantId,
          optionId: optionIdByCode(productPublicId, entry.option),
          optionValueId: optionValueIdByCode(productPublicId, entry.option, entry.value),
          createdAt: now,
        })
        .toSQL(),
    )
  }
  return stmts
}
