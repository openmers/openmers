import {
  optionValues,
  optionValueTranslations,
  productOptions,
  productTranslations,
  variantOptionValues,
} from "@openmers/db"
import { and, eq, inArray, sql } from "drizzle-orm"
import { type Db, inChunks } from "../platform"

function pickName(
  rows: ReadonlyArray<{ lang: string; channelId: number | null; name: string }>,
  lang: string,
): string {
  if (rows.length === 0) return ""
  const score = (row: { lang: string; channelId: number | null }) =>
    (row.lang === lang ? 0 : 2) + (row.channelId === null ? 1 : 0)
  return [...rows].sort((a, b) => score(a) - score(b))[0]?.name ?? ""
}

type ComboRow = {
  variantId: number
  optionId: number
  optionPosition: number
  valueCode: string
  lang: string | null
  name: string | null
}

function variantName(rows: ComboRow[] | undefined, lang: string): string {
  if (!rows || rows.length === 0) return ""
  const byOption = new Map<number, ComboRow[]>()
  for (const row of rows) {
    const list = byOption.get(row.optionId) ?? []
    list.push(row)
    byOption.set(row.optionId, list)
  }
  return [...byOption.values()]
    .sort((a, b) => (a[0]?.optionPosition ?? 0) - (b[0]?.optionPosition ?? 0))
    .map(
      (list) =>
        list.find((row) => row.lang === lang && row.name)?.name ??
        list[0]?.name ??
        list[0]?.valueCode ??
        "",
    )
    .filter((name) => name !== "")
    .join(" / ")
}

function grouped<T>(rows: readonly T[], key: (row: T) => number): Map<number, T[]> {
  const out = new Map<number, T[]>()
  for (const row of rows) out.set(key(row), [...(out.get(key(row)) ?? []), row])
  return out
}

/** Product name and option values ("Red / M") of variants, in `lang` where it is written. */
export async function variantLabels(
  db: Db,
  input: {
    rows: readonly { id: number; productId: number }[]
    lang: string
    channelId: number
  },
): Promise<Map<number, { product: string; variant: string }>> {
  const { rows, lang, channelId } = input
  const [names, combos] = await Promise.all([
    inChunks([...new Set(rows.map((row) => row.productId))], (chunk) =>
      db
        .select({
          productId: productTranslations.productId,
          lang: productTranslations.lang,
          channelId: productTranslations.channelId,
          name: productTranslations.name,
        })
        .from(productTranslations)
        .where(
          and(
            inArray(productTranslations.productId, chunk),
            sql`(${productTranslations.channelId} IS NULL OR ${productTranslations.channelId} = ${channelId})`,
          ),
        ),
    ),
    inChunks(
      rows.map((row) => row.id),
      (chunk) =>
        db
          .select({
            variantId: variantOptionValues.variantId,
            optionId: productOptions.id,
            optionPosition: productOptions.position,
            valueCode: optionValues.code,
            lang: optionValueTranslations.lang,
            name: optionValueTranslations.name,
          })
          .from(variantOptionValues)
          .innerJoin(productOptions, eq(productOptions.id, variantOptionValues.optionId))
          .innerJoin(optionValues, eq(optionValues.id, variantOptionValues.optionValueId))
          .leftJoin(
            optionValueTranslations,
            eq(optionValueTranslations.optionValueId, optionValues.id),
          )
          .where(inArray(variantOptionValues.variantId, chunk)),
    ),
  ])
  const namesOf = grouped(names, (row) => row.productId)
  const combosOf = grouped(combos, (row) => row.variantId)
  return new Map(
    rows.map((row) => [
      row.id,
      {
        product: pickName(namesOf.get(row.productId) ?? [], lang),
        variant: variantName(combosOf.get(row.id), lang),
      },
    ]),
  )
}
