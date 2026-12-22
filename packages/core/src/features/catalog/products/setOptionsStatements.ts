import { type SQL, sql } from "drizzle-orm"
import { type AtomicStatement, sqlStatement } from "../../../platform"
import type { ProductOptionDetail } from "./queries/getProduct"
import { optionIdByCode, optionValueIdByCode, productIdByPublicId } from "./statements"
import type { ProductOptionInput } from "./types"

type Target = { publicId: string; now: number; guard: SQL }

/** Removes values no variant on sale carries; links of deleted variants go along, images stay. */
function dropValues(valueIds: SQL, guard: SQL): AtomicStatement[] {
  return [
    sqlStatement(sql`DELETE FROM variant_option_values
      WHERE option_value_id IN ${valueIds} AND ${guard}`),
    sqlStatement(sql`UPDATE product_assets SET option_value_id = NULL
      WHERE option_value_id IN ${valueIds} AND ${guard}`),
    sqlStatement(sql`DELETE FROM option_value_translations
      WHERE option_value_id IN ${valueIds} AND ${guard}`),
    sqlStatement(sql`DELETE FROM option_values WHERE id IN ${valueIds} AND ${guard}`),
  ]
}

export function removalStatements(
  { publicId, guard }: Target,
  stored: readonly ProductOptionDetail[],
  options: readonly ProductOptionInput[],
): AtomicStatement[] {
  const stmts: AtomicStatement[] = []
  for (const old of stored) {
    const kept = options.find((option) => option.code === old.code)
    const optionId = optionIdByCode(publicId, old.code)
    if (kept) {
      for (const value of old.values) {
        if (kept.values.some((v) => v.code === value.code)) continue
        // A variant deleted earlier may still point at the value; one on sale stops the write.
        stmts.push(
          ...dropValues(
            sql`(SELECT ov.id FROM option_values ov WHERE ov.option_id = ${optionId}
              AND ov.code = ${value.code} AND NOT EXISTS (SELECT 1 FROM variant_option_values u
                JOIN product_variants pv ON pv.id = u.variant_id AND pv.deleted_at IS NULL
                WHERE u.option_value_id = ov.id))`,
            guard,
          ),
        )
      }
      continue
    }
    stmts.push(
      ...dropValues(
        sql`(SELECT ov.id FROM option_values ov WHERE ov.option_id = ${optionId})`,
        guard,
      ),
      sqlStatement(sql`DELETE FROM product_option_translations
        WHERE option_id = ${optionId} AND ${guard}`),
      sqlStatement(sql`DELETE FROM product_options WHERE id = ${optionId} AND ${guard}`),
    )
  }
  return stmts
}

/** Inserts what is new, moves what is kept and renames what was renamed (in every language). */
export function upsertStatements(
  { publicId, now, guard }: Target,
  stored: readonly ProductOptionDetail[],
  options: readonly ProductOptionInput[],
): AtomicStatement[] {
  const productId = productIdByPublicId(publicId)
  const langs = sql`(SELECT DISTINCT lang FROM product_translations
    WHERE product_id = ${productId} AND channel_id IS NULL) langs`
  const stmts: AtomicStatement[] = []
  options.forEach((option, position) => {
    const old = stored.find((item) => item.code === option.code)
    const optionId = optionIdByCode(publicId, option.code)
    stmts.push(
      sqlStatement(sql`INSERT INTO product_options (product_id, code, position, created_at, updated_at)
        SELECT ${productId}, ${option.code}, ${position}, ${now}, ${now} WHERE ${guard}
        ON CONFLICT (product_id, code) DO UPDATE
          SET position = excluded.position, updated_at = excluded.updated_at`),
    )
    if (old?.name !== option.name) {
      stmts.push(
        sqlStatement(sql`INSERT INTO product_option_translations
            (option_id, lang, name, created_at, updated_at)
          SELECT ${optionId}, langs.lang, ${option.name}, ${now}, ${now} FROM ${langs} WHERE ${guard}
          ON CONFLICT (option_id, lang) DO UPDATE
            SET name = excluded.name, updated_at = excluded.updated_at`),
      )
    }
    option.values.forEach((value, index) => {
      const valueId = optionValueIdByCode(publicId, option.code, value.code)
      stmts.push(
        sqlStatement(sql`INSERT INTO option_values (option_id, code, position, created_at, updated_at)
          SELECT ${optionId}, ${value.code}, ${index}, ${now}, ${now} WHERE ${guard}
          ON CONFLICT (option_id, code) DO UPDATE
            SET position = excluded.position, updated_at = excluded.updated_at`),
      )
      if (old?.values.find((item) => item.code === value.code)?.name === value.name) return
      stmts.push(
        sqlStatement(sql`INSERT INTO option_value_translations
            (option_value_id, lang, name, created_at, updated_at)
          SELECT ${valueId}, langs.lang, ${value.name}, ${now}, ${now} FROM ${langs} WHERE ${guard}
          ON CONFLICT (option_value_id, lang) DO UPDATE
            SET name = excluded.name, updated_at = excluded.updated_at`),
      )
    })
    if (old) return
    // Read at write time, so a variant added a moment ago gets the new option too.
    stmts.push(
      sqlStatement(sql`INSERT INTO variant_option_values
          (variant_id, option_id, option_value_id, created_at)
        SELECT v.id, ${optionId},
          ${optionValueIdByCode(publicId, option.code, option.values[0]?.code as string)}, ${now}
        FROM product_variants v
        WHERE v.product_id = ${productId} AND v.deleted_at IS NULL AND ${guard}`),
    )
  })
  return stmts
}
