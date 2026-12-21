import { productVariants, shippingMethods, taxCategories, taxRates, zones } from "@openmers/db"
import { and, count, eq, isNull } from "drizzle-orm"
import type { AtomicStatement, Platform } from "../../platform"
import { newPublicId, PUBLIC_ID_PREFIXES } from "../ids"
import { TaxError } from "./types"

export type SetTaxRateInput = {
  zonePublicId: string
  categoryCode: string
  /** Basis points (20% = 2000); `null` clears the rate. */
  rateBp: number | null
}

export type SetTaxRateResult = {
  /** Statements for one `atomic()` call. */
  statements: AtomicStatement[]
  change: "created" | "updated" | "deleted" | "unchanged"
  /** Rate before the change; `null` when there was none. */
  before: number | null
}

function invalidRate(rateBp: number): boolean {
  return !Number.isInteger(rateBp) || rateBp < 0 || rateBp > 10000
}

/** Live variants and shipping methods taxed through one category. */
async function categoryUse(db: Platform["db"], categoryId: number): Promise<number> {
  const [[variants], [methods]] = await Promise.all([
    db
      .select({ n: count() })
      .from(productVariants)
      .where(and(eq(productVariants.taxCategoryId, categoryId), isNull(productVariants.deletedAt))),
    db
      .select({ n: count() })
      .from(shippingMethods)
      .where(eq(shippingMethods.taxCategoryId, categoryId)),
  ])
  return (variants?.n ?? 0) + (methods?.n ?? 0)
}

/**
 * Statements that set or clear the customer-group-less rate of one zone and category. Unknown zone
 * or category is a NOT_FOUND; a rate outside 0..10000 basis points is INVALID_INPUT. A `null` rate
 * deletes the row, and a missing row with `null` is `unchanged`. A rate still used by a variant or a
 * shipping method is not deleted (CONFLICT): they would silently sell untaxed; 0 says that on purpose.
 */
export async function setTaxRate(
  p: Pick<Platform, "db">,
  input: SetTaxRateInput,
  now: number,
): Promise<SetTaxRateResult> {
  const rateBp = input.rateBp
  if (rateBp !== null && invalidRate(rateBp)) {
    throw new TaxError("INVALID_INPUT", "rateBp must be an integer between 0 and 10000")
  }

  const [zone] = await p.db
    .select({ id: zones.id })
    .from(zones)
    .where(eq(zones.publicId, input.zonePublicId))
  if (!zone) throw new TaxError("NOT_FOUND", `unknown tax zone ${input.zonePublicId}`)

  const [category] = await p.db
    .select({ id: taxCategories.id })
    .from(taxCategories)
    .where(eq(taxCategories.code, input.categoryCode))
  if (!category) {
    throw new TaxError("NOT_FOUND", `unknown tax category ${input.categoryCode}`)
  }

  const [current] = await p.db
    .select({ id: taxRates.id, rateBp: taxRates.rateBp })
    .from(taxRates)
    .where(
      and(
        eq(taxRates.zoneId, zone.id),
        eq(taxRates.taxCategoryId, category.id),
        isNull(taxRates.customerGroupId),
      ),
    )

  if (rateBp === null) {
    if (!current) return { statements: [], change: "unchanged", before: null }
    const used = await categoryUse(p.db, category.id)
    if (used > 0) {
      throw new TaxError(
        "CONFLICT",
        `This rate is used by ${used} variants or shipping methods. Set it to 0 to sell them without tax, or move them to another tax category first.`,
      )
    }
    return {
      statements: [p.db.delete(taxRates).where(eq(taxRates.id, current.id)).toSQL()],
      change: "deleted",
      before: current.rateBp,
    }
  }

  if (!current) {
    return {
      statements: [
        p.db
          .insert(taxRates)
          .values({
            publicId: newPublicId(PUBLIC_ID_PREFIXES.tax_rates),
            zoneId: zone.id,
            taxCategoryId: category.id,
            customerGroupId: null,
            rateBp,
            createdAt: now,
            updatedAt: now,
          })
          .toSQL(),
      ],
      change: "created",
      before: null,
    }
  }

  if (current.rateBp === rateBp) return { statements: [], change: "unchanged", before: rateBp }

  return {
    statements: [
      p.db
        .update(taxRates)
        .set({ rateBp, updatedAt: now })
        .where(eq(taxRates.id, current.id))
        .toSQL(),
    ],
    change: "updated",
    before: current.rateBp,
  }
}
