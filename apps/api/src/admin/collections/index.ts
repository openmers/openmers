import { contract, RpcError } from "@openmers/contract"
import {
  addCollectionProducts,
  createCollection,
  deleteCollection,
  duplicateCollection,
  getCollection,
  listCollections,
  listFilterPages,
  moveCollection,
  removeCollectionProducts,
  reorderCollectionProducts,
  setCollectionChannels,
  setCollectionProducts,
  updateCollection,
} from "@openmers/core"
import { collections, collectionVariants, products, productVariants } from "@openmers/db"
import { eq } from "drizzle-orm"
import { Hono } from "hono"
import { fromContract } from "../../rpc/adminRoute"
import type { ApiContext } from "../../rpc/base"
import type { RpcEnv } from "../../rpc/context"
import { assertRecordAccess, type Procedure } from "../accessScope"
import { assertProductAccess, productScope } from "../products/access"

const list = fromContract(contract.admin.collections.list)
const get = fromContract(contract.admin.collections.get)
const filterPages = fromContract(contract.admin.collections.filterPages)
const create = fromContract(contract.admin.collections.create)
const update = fromContract(contract.admin.collections.update)
const duplicate = fromContract(contract.admin.collections.duplicate)
const remove = fromContract(contract.admin.collections.delete)
const move = fromContract(contract.admin.collections.move)
const setChannels = fromContract(contract.admin.collections.setChannels)
const setProducts = fromContract(contract.admin.collections.setProducts)
const addProducts = fromContract(contract.admin.collections.addProducts)
const removeProducts = fromContract(contract.admin.collections.removeProducts)
const reorderProducts = fromContract(contract.admin.collections.reorderProducts)

type AccessContext = Pick<ApiContext, "admin" | "apiKey" | "platform">

/** Product `public_id`s currently stored in the collection (a replace's dropped members). */
async function memberProductPublicIds(context: AccessContext, publicId: string): Promise<string[]> {
  const rows = await context.platform.db
    .selectDistinct({ publicId: products.publicId })
    .from(collections)
    .innerJoin(collectionVariants, eq(collectionVariants.collectionId, collections.id))
    .innerJoin(productVariants, eq(productVariants.id, collectionVariants.variantId))
    .innerJoin(products, eq(products.id, productVariants.productId))
    .where(eq(collections.publicId, publicId))
  return rows.map((row) => row.publicId)
}

/** Products a replace adds or drops; kept members are left alone and need not be in scope. */
function membershipDelta(current: readonly string[], requested: readonly string[]): string[] {
  const now = new Set(current)
  const next = new Set(requested.map((id) => id.trim()))
  return [...[...next].filter((id) => !now.has(id)), ...[...now].filter((id) => !next.has(id))]
}

/**
 * The admin must be allowed every product this write adds or removes; one denial rejects the whole
 * request before anything is written, so membership cannot reach or probe an out-of-policy product.
 * `currentMembers` (a replace) loads the stored members only after the policy check, so the extra
 * query is skipped when there is no policy.
 */
async function assertMembershipProducts(
  context: AccessContext,
  procedure: Procedure,
  requested: readonly string[],
  currentMembers?: () => Promise<readonly string[]>,
): Promise<void> {
  const scope = await productScope(context)
  if (scope.kind === "allowAll") return
  const ids = currentMembers ? membershipDelta(await currentMembers(), requested) : requested
  await Promise.all(ids.map((id) => assertProductAccess(context, procedure, "products", id, scope)))
}

/** Admin collections (`/rpc/admin/collections/*`): thin handlers over `core`, scoped to the current channel. */
export const collectionsRoutes = new Hono<RpcEnv>()
  .post("/list", list.guard, list.input, async (c) =>
    c.json(await listCollections(c.var.rpc.ctx, c.req.valid("json")), 200),
  )
  .post("/get", get.guard, get.input, async (c) => {
    const { publicId } = c.req.valid("json")
    await assertRecordAccess(c.var.rpc, contract.admin.collections.get, "collections", publicId)
    const collection = await getCollection(c.var.rpc.ctx, publicId)
    if (!collection) throw new RpcError("NOT_FOUND", { message: "collection not found" })
    return c.json(collection, 200)
  })
  .post("/filterPages", filterPages.guard, filterPages.input, async (c) => {
    const { publicId } = c.req.valid("json")
    const procedure = contract.admin.collections.filterPages
    await assertRecordAccess(c.var.rpc, procedure, "collections", publicId)
    const pages = await listFilterPages(c.var.rpc.ctx, publicId)
    if (!pages) throw new RpcError("NOT_FOUND", { message: "collection not found" })
    return c.json(pages, 200)
  })
  .post("/create", create.guard, create.input, async (c) => {
    const input = c.req.valid("json")
    if (input.parentId) {
      await assertRecordAccess(
        c.var.rpc,
        contract.admin.collections.create,
        "collections",
        input.parentId,
      )
    }
    const created = await createCollection(c.var.rpc.ctx, input)
    c.var.rpc.invalidateCommerce?.()
    return c.json({ ok: true as const, ...created }, 200)
  })
  .post("/update", update.guard, update.input, async (c) => {
    const input = c.req.valid("json")
    await assertRecordAccess(
      c.var.rpc,
      contract.admin.collections.update,
      "collections",
      input.publicId,
    )
    const updated = await updateCollection(c.var.rpc.ctx, input)
    c.var.rpc.invalidateCommerce?.()
    return c.json({ ok: true as const, ...updated }, 200)
  })
  .post("/duplicate", duplicate.guard, duplicate.input, async (c) => {
    const { publicId } = c.req.valid("json")
    await assertRecordAccess(
      c.var.rpc,
      contract.admin.collections.duplicate,
      "collections",
      publicId,
    )
    const created = await duplicateCollection(c.var.rpc.ctx, { publicId })
    c.var.rpc.invalidateCommerce?.()
    return c.json({ ok: true as const, ...created }, 200)
  })
  .post("/delete", remove.guard, remove.input, async (c) => {
    const input = c.req.valid("json")
    await assertRecordAccess(
      c.var.rpc,
      contract.admin.collections.delete,
      "collections",
      input.publicId,
    )
    const deleted = await deleteCollection(c.var.rpc.ctx, input)
    c.var.rpc.invalidateCommerce?.()
    return c.json({ ok: true as const, ...deleted }, 200)
  })
  .post("/move", move.guard, move.input, async (c) => {
    const input = c.req.valid("json")
    await assertRecordAccess(
      c.var.rpc,
      contract.admin.collections.move,
      "collections",
      input.publicId,
    )
    if (input.parentId) {
      await assertRecordAccess(
        c.var.rpc,
        contract.admin.collections.move,
        "collections",
        input.parentId,
      )
    }
    const moved = await moveCollection(c.var.rpc.ctx, input)
    c.var.rpc.invalidateCommerce?.()
    return c.json({ ok: true as const, ...moved }, 200)
  })
  .post("/setChannels", setChannels.guard, setChannels.input, async (c) => {
    const input = c.req.valid("json")
    await assertRecordAccess(
      c.var.rpc,
      contract.admin.collections.setChannels,
      "collections",
      input.publicId,
      input.channelIds,
    )
    const result = await setCollectionChannels(c.var.rpc.ctx, input)
    c.var.rpc.invalidateCommerce?.()
    return c.json({ ok: true as const, ...result }, 200)
  })
  .post("/setProducts", setProducts.guard, setProducts.input, async (c) => {
    const input = c.req.valid("json")
    const procedure = contract.admin.collections.setProducts
    await assertRecordAccess(c.var.rpc, procedure, "collections", input.publicId)
    // A replace only touches the members it adds or drops; kept members stay untouched.
    await assertMembershipProducts(c.var.rpc, procedure, input.productPublicIds, () =>
      memberProductPublicIds(c.var.rpc, input.publicId),
    )
    const result = await setCollectionProducts(c.var.rpc.ctx, input)
    c.var.rpc.invalidateCommerce?.()
    return c.json({ ok: true as const, ...result }, 200)
  })
  .post("/addProducts", addProducts.guard, addProducts.input, async (c) => {
    const input = c.req.valid("json")
    const procedure = contract.admin.collections.addProducts
    await assertRecordAccess(c.var.rpc, procedure, "collections", input.publicId)
    await assertMembershipProducts(c.var.rpc, procedure, input.productPublicIds)
    const result = await addCollectionProducts(c.var.rpc.ctx, input)
    c.var.rpc.invalidateCommerce?.()
    return c.json({ ok: true as const, ...result }, 200)
  })
  .post("/removeProducts", removeProducts.guard, removeProducts.input, async (c) => {
    const input = c.req.valid("json")
    const procedure = contract.admin.collections.removeProducts
    await assertRecordAccess(c.var.rpc, procedure, "collections", input.publicId)
    await assertMembershipProducts(c.var.rpc, procedure, input.productPublicIds)
    const result = await removeCollectionProducts(c.var.rpc.ctx, input)
    c.var.rpc.invalidateCommerce?.()
    return c.json({ ok: true as const, ...result }, 200)
  })
  .post("/reorderProducts", reorderProducts.guard, reorderProducts.input, async (c) => {
    const input = c.req.valid("json")
    const procedure = contract.admin.collections.reorderProducts
    await assertRecordAccess(c.var.rpc, procedure, "collections", input.publicId)
    // The moved product must also be one the admin may manage under its record policy.
    await assertProductAccess(c.var.rpc, procedure, "products", input.productPublicId)
    const result = await reorderCollectionProducts(c.var.rpc.ctx, input)
    c.var.rpc.invalidateCommerce?.()
    return c.json({ ok: true as const, ...result }, 200)
  })
