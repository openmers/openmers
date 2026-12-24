import { contract } from "@openmers/contract"
import {
  CatalogError,
  createProduct,
  deleteProduct,
  updateProduct,
  upsertMany,
} from "@openmers/core"
import { products } from "@openmers/db"
import { sql } from "drizzle-orm"
import { Hono } from "hono"
import { fromContract } from "../../rpc/adminRoute"
import type { RpcEnv } from "../../rpc/context"
import { productCondition, productDenial, productScope, productUpdateGate } from "./access"

const createMany = fromContract(contract.admin.products.createMany)
const upsert = fromContract(contract.admin.products.upsertMany)
const change = fromContract(contract.admin.products.updateMany)
const removeMany = fromContract(contract.admin.products.deleteMany)

/**
 * Admin product bulk routes (`/rpc/admin/products/*Many`): one entry per item, a bad entry reports its
 * code and the rest still commit. Split from `index.ts` to keep each chain short.
 */
export const bulkRoutes = new Hono<RpcEnv>()
  .post("/createMany", createMany.guard, createMany.input, async (c) => {
    const results = []
    const scope = await productCondition(c.var.rpc)
    for (const [index, item] of c.req.valid("json").items.entries()) {
      try {
        const created = await createProduct(c.var.rpc.ctx, item, scope)
        results.push({ ok: true as const, index, value: { ok: true as const, ...created } })
      } catch (error) {
        if (!(error instanceof CatalogError)) throw error
        results.push({ ok: false as const, index, code: error.code, message: error.message })
      }
    }
    return c.json(results, 200)
  })
  .post("/upsertMany", upsert.guard, upsert.input, async (c) => {
    const results = await upsertMany(
      c.var.rpc.ctx,
      c.req.valid("json").items,
      await productUpdateGate(c.var.rpc, contract.admin.products.upsertMany),
      await productCondition(c.var.rpc),
    )
    return c.json(
      results.map((result) =>
        result.ok
          ? {
              ok: true as const,
              index: result.index,
              value: {
                status: result.status,
                publicId: result.publicId,
                version: result.version,
              },
            }
          : {
              ok: false as const,
              index: result.index,
              code: result.code,
              message: result.message,
            },
      ),
      200,
    )
  })
  .post("/updateMany", change.guard, change.input, async (c) => {
    const { items, patch } = c.req.valid("json")
    const { addTags, removeTags, ...fields } = patch
    const ids = items.map((item) => item.publicId)
    const stored =
      addTags || removeTags
        ? await c.var.rpc.platform.db
            .select({ id: products.publicId, tags: products.tags })
            .from(products)
            // one parameter: D1 takes at most 100 of them
            .where(
              sql`${products.publicId} IN (SELECT value FROM json_each(${JSON.stringify(ids)}))`,
            )
        : []
    const tagsOf = new Map(stored.map((row) => [row.id, row.tags ?? []]))
    const scope = await productScope(c.var.rpc)
    const results = []
    for (const [index, item] of items.entries()) {
      const denial = await productDenial(
        c.var.rpc,
        contract.admin.products.updateMany,
        "products",
        item.publicId,
        scope,
      )
      if (denial) {
        results.push({ ok: false as const, index, code: denial })
        continue
      }
      const kept = tagsOf.get(item.publicId)?.filter((tag) => !removeTags?.includes(tag))
      const tags = kept && [...new Set([...kept, ...(addTags ?? [])])]
      try {
        const updated = await updateProduct(c.var.rpc.ctx, {
          ...item,
          patch: { ...fields, ...(tags ? { tags } : {}) },
        })
        results.push({ ok: true as const, index, value: { ok: true as const, ...updated } })
      } catch (error) {
        if (!(error instanceof CatalogError)) throw error
        results.push({ ok: false as const, index, code: error.code, message: error.message })
      }
    }
    return c.json(results, 200)
  })
  .post("/deleteMany", removeMany.guard, removeMany.input, async (c) => {
    const results = []
    const scope = await productScope(c.var.rpc)
    for (const [index, item] of c.req.valid("json").items.entries()) {
      const denial = await productDenial(
        c.var.rpc,
        contract.admin.products.deleteMany,
        "products",
        item.publicId,
        scope,
      )
      if (denial) {
        results.push({ ok: false as const, index, code: denial })
        continue
      }
      try {
        const deleted = await deleteProduct(c.var.rpc.ctx, item)
        results.push({ ok: true as const, index, value: { ok: true as const, ...deleted } })
      } catch (error) {
        if (!(error instanceof CatalogError)) throw error
        results.push({ ok: false as const, index, code: error.code, message: error.message })
      }
    }
    return c.json(results, 200)
  })
