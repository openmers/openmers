import { productVariants, variantComponents } from "@openmers/db"
import { and, eq, inArray, isNull, or, sql } from "drizzle-orm"
import { type AtomicStatement, affected, guardedInsertStatement } from "../../../platform"
import { auditStatement } from "../../audit"
import { reindexForVariantStatement } from "../products/reindexForVariant"
import { auditActorOf, type CatalogCtx, CatalogError } from "../products/types"

export const MAX_SET_COMPONENTS = 20

export type SetComponentsInput = {
  variantId: string
  /** What one set contains, by variant public id; an empty list makes it an ordinary variant again. */
  components: readonly { variantId: string; quantity: number }[]
}

/** The rules between sets, held again at write time: no set inside a set, no stock of its own. */
function setRules(id: number, componentIds: readonly number[]) {
  if (componentIds.length === 0) return sql`1 = 1`
  const ids = sql.join(
    componentIds.map((component) => sql`${component}`),
    sql`, `,
  )
  return sql`NOT EXISTS (SELECT 1 FROM "variant_components" x
      WHERE x."component_id" = ${id} OR x."variant_id" IN (${ids}))
    AND NOT EXISTS (SELECT 1 FROM "stock_levels" s
      WHERE s."variant_id" = ${id} AND (s."on_hand" > 0 OR s."reserved" > 0))`
}

async function loadComponents(ctx: CatalogCtx, input: SetComponentsInput) {
  const { components } = input
  const wanted = components.map((component) => component.variantId)
  if (wanted.includes(input.variantId)) {
    throw new CatalogError("INVALID_INPUT", "a set cannot contain itself")
  }
  if (new Set(wanted).size !== wanted.length) {
    throw new CatalogError(
      "INVALID_INPUT",
      "a component is listed twice; raise its quantity instead",
    )
  }
  if (wanted.length > MAX_SET_COMPONENTS) {
    throw new CatalogError("INVALID_INPUT", `a set holds at most ${MAX_SET_COMPONENTS} components`)
  }
  for (const { quantity } of components) {
    if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 999) {
      throw new CatalogError("INVALID_INPUT", "a component's quantity must be between 1 and 999")
    }
  }
  if (wanted.length === 0) return []
  const rows = await ctx.platform.db
    .select({
      id: productVariants.id,
      publicId: productVariants.publicId,
      sku: productVariants.sku,
      fulfillmentType: productVariants.fulfillmentType,
    })
    .from(productVariants)
    .where(and(inArray(productVariants.publicId, wanted), isNull(productVariants.deletedAt)))
  const byId = new Map(rows.map((row) => [row.publicId, row]))
  return components.map(({ variantId, quantity }) => {
    const row = byId.get(variantId)
    if (!row) throw new CatalogError("NOT_FOUND", `component ${variantId} not found`)
    if (row.fulfillmentType !== "physical") {
      throw new CatalogError(
        "INVALID_INPUT",
        `${row.sku} is a digital product; a set ships physical ones`,
      )
    }
    return { id: row.id, sku: row.sku, quantity }
  })
}

/**
 * Makes a variant a set of other variants, or changes what it contains. Orders keep the contents
 * they were sold with, so this can change at any time. Every write is bound to the variant's
 * version and to `setRules`; the version update is last.
 */
export async function setVariantComponents(
  ctx: CatalogCtx,
  input: SetComponentsInput,
): Promise<{ version: number }> {
  const p = ctx.platform
  const variant = (
    await p.db
      .select({
        id: productVariants.id,
        version: productVariants.version,
        fulfillmentType: productVariants.fulfillmentType,
        base: productVariants.baseVariantId,
        unitFactor: productVariants.unitFactor,
      })
      .from(productVariants)
      .where(and(eq(productVariants.publicId, input.variantId), isNull(productVariants.deletedAt)))
      .limit(1)
  )[0]
  if (!variant) throw new CatalogError("NOT_FOUND", "variant not found")
  const components = await loadComponents(ctx, input)
  if (components.length > 0) {
    if (variant.fulfillmentType !== "physical") {
      throw new CatalogError("INVALID_INPUT", "a digital product cannot be a set")
    }
    if (variant.base !== null || variant.unitFactor !== 1) {
      throw new CatalogError("INVALID_INPUT", "a pack cannot be a set; set its unit factor to 1")
    }
  }

  const rules = setRules(
    variant.id,
    components.map((component) => component.id),
  )
  const guard = sql`EXISTS (SELECT 1 FROM "product_variants" v WHERE v."id" = ${variant.id}
    AND v."version" = ${variant.version} AND v."deleted_at" IS NULL) AND ${rules}`
  const stmts: AtomicStatement[] = [
    auditStatement(
      p.db,
      {
        actor: auditActorOf(ctx),
        action: "products:write",
        entityType: "product_variant",
        entityPublicId: input.variantId,
        channelId: ctx.channel.id,
        after: { components: components.map(({ sku, quantity }) => ({ sku, quantity })) },
        requestId: ctx.requestId,
      },
      ctx.now,
      guard,
    ),
    reindexForVariantStatement(sql`${variant.id}`, ctx.now, guard, ctx.requestId),
    p.db
      .delete(variantComponents)
      .where(and(eq(variantComponents.variantId, variant.id), guard))
      .toSQL(),
    ...components.map((component, position) =>
      guardedInsertStatement(
        variantComponents,
        {
          variantId: variant.id,
          componentId: component.id,
          quantity: component.quantity,
          position,
          createdAt: ctx.now,
        },
        guard,
      ),
    ),
    p.db
      .update(productVariants)
      .set({ version: sql`${productVariants.version} + 1`, updatedAt: ctx.now })
      .where(and(eq(productVariants.id, variant.id), guard))
      .toSQL(),
  ]
  const result = await p.atomic(stmts)
  if (!affected(result, stmts.length - 1)) throw await whyNot(ctx, variant.id, components)
  return { version: variant.version + 1 }
}

async function whyNot(
  ctx: CatalogCtx,
  id: number,
  components: readonly { id: number; sku: string }[],
): Promise<CatalogError> {
  const ids = components.map((component) => component.id)
  const nested = await ctx.platform.db
    .select({ variantId: variantComponents.variantId })
    .from(variantComponents)
    .where(
      or(
        eq(variantComponents.componentId, id),
        ids.length > 0 ? inArray(variantComponents.variantId, ids) : undefined,
      ),
    )
    .limit(1)
  const inside = nested[0]
  if (inside) {
    const sku = components.find((component) => component.id === inside.variantId)?.sku
    return new CatalogError(
      "INVALID_INPUT",
      sku ? `${sku} is a set itself; a set cannot contain a set` : "this variant is part of a set",
    )
  }
  const [stocked] = await ctx.platform.db
    .select({
      own: sql<number>`EXISTS (SELECT 1 FROM "stock_levels" s
        WHERE s."variant_id" = ${productVariants.id} AND (s."on_hand" > 0 OR s."reserved" > 0))`,
    })
    .from(productVariants)
    .where(eq(productVariants.id, id))
  return stocked?.own
    ? new CatalogError(
        "INVALID_INPUT",
        "this variant has stock of its own; bring it to zero first, a set sells its components",
      )
    : new CatalogError("CONFLICT", "version conflict: variant changed by another write")
}
