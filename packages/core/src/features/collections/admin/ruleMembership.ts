import {
  collections,
  collectionVariants,
  productFacetValues,
  products,
  productVariants,
  variantFacetValues,
} from "@openmers/db"
import { and, eq, inArray, isNotNull, isNull, type SQL, sql } from "drizzle-orm"
import type { JobHandler } from "../../../jobs/types"
import {
  type AtomicStatement,
  type Db,
  inChunks,
  type Platform,
  sqlStatement,
} from "../../../platform"
import { enqueueStatement } from "../../outbox"
import { loadRuleFacts } from "./ruleFacts"
import { FACET_RULE_CODE, ruleMatches, ruleOf, type StoredRule } from "./rules"
import { reindexStatements } from "./statements"

export const COLLECTION_RULES_EVENT = "collection.rules"
/** Products enqueued for reindex per rule job chunk. */
export const COLLECTION_RULES_CHUNK = 100

/** Live rule-based collections. shortcut: every reindex reads all of them; index rule values when there are thousands. */
async function ruleCollections(db: Db): Promise<{ id: number; rule: StoredRule }[]> {
  const rows = await db
    .select({ id: collections.id, filters: collections.filters })
    .from(collections)
    .where(and(isNull(collections.deletedAt), isNotNull(collections.filters)))
  return rows.flatMap((row) => {
    const rule = ruleOf(row.filters)
    return rule ? [{ id: row.id, rule }] : []
  })
}

/**
 * Rewrites the product's rows in every rule-based collection from its current facet values (product
 * values apply to each variant). Runs at the start of the product's reindex, so any product, variant or
 * facet link change that reindexes the product also refreshes its rule membership. Idempotent.
 */
export async function syncRuleMemberships(platform: Platform, productPublicId: string) {
  const db = platform.db
  const product = (
    await db
      .select({ id: products.id, deletedAt: products.deletedAt })
      .from(products)
      .where(eq(products.publicId, productPublicId))
      .limit(1)
  )[0]
  if (!product) return
  const rules = await ruleCollections(db)
  if (rules.length === 0) return
  const variants = await db
    .select({ id: productVariants.id, deletedAt: productVariants.deletedAt })
    .from(productVariants)
    .where(eq(productVariants.productId, product.id))
  const live = product.deletedAt === null ? variants.filter((v) => v.deletedAt === null) : []
  const productValues = await db
    .select({ id: productFacetValues.facetValueId })
    .from(productFacetValues)
    .where(eq(productFacetValues.productId, product.id))
  const variantValues = await inChunks(
    live.map((variant) => variant.id),
    (chunk) =>
      db
        .select({ variantId: variantFacetValues.variantId, id: variantFacetValues.facetValueId })
        .from(variantFacetValues)
        .where(inArray(variantFacetValues.variantId, chunk)),
  )
  const facts = await loadRuleFacts(db, product.id)
  const stmts: AtomicStatement[] = [
    sqlStatement(sql`DELETE FROM ${collectionVariants}
      WHERE ${collectionVariants.variantId} IN
        (SELECT ${productVariants.id} FROM ${productVariants} WHERE ${productVariants.productId} = ${product.id})
        AND ${collectionVariants.collectionId} IN (SELECT ${collections.id} FROM ${collections}
          WHERE json_extract(${collections.filters}, '$[0].code') = ${FACET_RULE_CODE})`),
  ]
  for (const variant of live) {
    const values = new Set(productValues.map((row) => row.id))
    for (const row of variantValues) if (row.variantId === variant.id) values.add(row.id)
    const known = facts.get(variant.id)
    for (const { id, rule } of rules) {
      if (!known || !ruleMatches(rule, values, known)) continue
      stmts.push(
        db
          .insert(collectionVariants)
          .values({ collectionId: id, variantId: variant.id, position: 0 })
          .onConflictDoNothing()
          .toSQL(),
      )
    }
  }
  await platform.atomic(stmts)
}

/** Outbox row of one rule job chunk; the key merges a duplicate pending start. */
export function collectionRulesJob(
  db: Db,
  collectionPublicId: string,
  cursor: number,
  now: number,
  requestId?: string,
  when?: SQL,
): AtomicStatement {
  return enqueueStatement(
    db,
    {
      kind: "collection",
      event: COLLECTION_RULES_EVENT,
      payload: { collection: collectionPublicId, cursor },
      dedupeKey: `collection:rules:${collectionPublicId}:${cursor}`,
      requestId,
    },
    now,
    when,
  )
}

/**
 * Products that may enter or leave the rule: current members plus holders of any rule value. A
 * condition can fit any product, so with one every product is looked at.
 */
async function candidatePage(db: Db, collectionId: number, rule: StoredRule, cursor: number) {
  const ids = JSON.stringify(rule.facetValueIds)
  const every = rule.conditions.length > 0 ? 1 : 0
  return db
    .select({ id: products.id, publicId: products.publicId })
    .from(products)
    .where(
      sql`${products.id} > ${cursor} AND (${every} = 1 OR
        ${products.id} IN (SELECT pv.product_id FROM collection_variants cv
          JOIN product_variants pv ON pv.id = cv.variant_id WHERE cv.collection_id = ${collectionId})
        OR ${products.id} IN (SELECT product_id FROM product_facet_values
          WHERE facet_value_id IN (SELECT value FROM json_each(${ids})))
        OR ${products.id} IN (SELECT pv.product_id FROM variant_facet_values vfv
          JOIN product_variants pv ON pv.id = vfv.variant_id
          WHERE vfv.facet_value_id IN (SELECT value FROM json_each(${ids}))))`,
    )
    .orderBy(products.id)
    .limit(COLLECTION_RULES_CHUNK)
}

/**
 * One chunk after a rule change: enqueues `reindex(product)` for the next candidates (each reindex
 * syncs the product's rule membership) and chains the next chunk. Stops when the rule was removed.
 */
export const collectionRulesHandler: JobHandler = async (job, { platform, now }) => {
  const publicId = job.payload.collection
  const cursor = Number(job.payload.cursor ?? 0)
  if (typeof publicId !== "string" || !Number.isSafeInteger(cursor) || cursor < 0) {
    throw new Error("INVALID_PAYLOAD: collection.rules needs collection and cursor")
  }
  const row = (
    await platform.db
      .select({ id: collections.id, filters: collections.filters })
      .from(collections)
      .where(and(eq(collections.publicId, publicId), isNull(collections.deletedAt)))
      .limit(1)
  )[0]
  const rule = row ? ruleOf(row.filters) : null
  if (!row || !rule) return
  const page = await candidatePage(platform.db, row.id, rule, cursor)
  const stmts = reindexStatements(
    platform.db,
    page.map((entry) => entry.publicId),
    now,
  )
  const last = page.at(-1)
  if (page.length === COLLECTION_RULES_CHUNK && last) {
    stmts.push(collectionRulesJob(platform.db, publicId, last.id, now))
  }
  if (stmts.length > 0) await platform.atomic(stmts)
}
