import {
  optionValues,
  optionValueTranslations,
  productOptions,
  productOptionTranslations,
  productTranslations,
  productVariants,
  variantOptionValues,
} from "@openmers/db"
import { type SQL, sql } from "drizzle-orm"
import { type AtomicStatement, type Db, guardedInsertStatement } from "../../../platform"
import { backorderStockStatement } from "../variants/backorderStock"
import { goodsFields } from "../variants/goodsFields"
import type { resolveCreateTranslations } from "./resolveSlug"
import {
  optionIdByCode,
  optionValueIdByCode,
  taxCategoryIdByCode,
  variantIdByPublicId,
} from "./statements"
import type { CatalogCtx, CreateProductInput } from "./types"

type Translations = Awaited<ReturnType<typeof resolveCreateTranslations>>
type Options = NonNullable<CreateProductInput["options"]>
type Variant = CreateProductInput["variants"][number] & { sku: string }
type Rows = {
  db: Db
  now: number
  productId: SQL
  productPublicId: string
  channel: CatalogCtx["channel"]
}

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
      stmts.push(
        guardedInsertStatement(
          optionValueTranslations,
          {
            optionValueId: optionValueIdByCode(productPublicId, option.code, value.code),
            lang: sql`j."value"`,
            name: value.name,
            createdAt: now,
            updatedAt: now,
          },
          sql`1 = 1`,
          sql`json_each(${JSON.stringify(translations.map((t) => t.lang))}) j`,
        ),
      )
    })
  })
  return stmts
}

/** The variant row and its option-value links. */
export function variantRows(
  { db, now, productId, channel }: Rows,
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
        trackInventory:
          !variant.giftCard && (variant.trackInventory ?? variant.fulfillmentType !== "digital"),
        allowBackorder: variant.allowBackorder ?? false,
        backorderFloor: variant.backorderFloor ?? null,
        minOrderQty: variant.minOrderQty ?? null,
        orderMultiple: variant.orderMultiple ?? null,
        fulfillmentType: variant.giftCard ? "digital" : (variant.fulfillmentType ?? "physical"),
        giftCard: variant.giftCard ?? false,
        leadTimeDays: variant.leadTimeDays ?? null,
        ...goodsFields(variant, channel),
        customFields: variant.customFields ?? null,
        createdAt: now,
        updatedAt: now,
      })
      .toSQL(),
  )
  if (variant.allowBackorder) stmts.push(backorderStockStatement(variantPublicId, channel.id, now))
  const variantId = variantIdByPublicId(variantPublicId)
  if (variant.optionValues?.length) {
    // an unknown code stays NULL and is refused by the NOT NULL column, as a missing id was
    stmts.push(
      guardedInsertStatement(
        variantOptionValues,
        { variantId, optionId: sql`o."id"`, optionValueId: sql`v."id"`, createdAt: now },
        sql`1 = 1`,
        sql`json_each(${JSON.stringify(variant.optionValues)}) j
          LEFT JOIN "product_options" o ON o."product_id" = ${productId}
            AND o."code" = json_extract(j."value", '$.option')
          LEFT JOIN "option_values" v ON v."option_id" = o."id"
            AND v."code" = json_extract(j."value", '$.value')`,
      ),
    )
  }
  return stmts
}
