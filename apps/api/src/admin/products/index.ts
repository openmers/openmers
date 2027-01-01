import { contract, RpcError } from "@openmers/contract"
import {
  createProduct,
  deleteProduct,
  duplicateProduct,
  getProduct,
  listProducts,
  productLabels,
  setProductOptions,
  updateProduct,
  usedOptions,
} from "@openmers/core"
import { Hono } from "hono"
import { fromContract, guardOf } from "../../rpc/adminRoute"
import type { RpcEnv } from "../../rpc/context"
import { adminScope } from "../accessScope"
import { assertProductAccess, productCondition } from "./access"
import { bulkRoutes } from "./bulk"
import { digitalRoutes } from "./digital"
import { importRoutes } from "./importCsv"
import { productMediaRoutes } from "./media"
import { relatedRoutes } from "./related"
import { variantsRoutes } from "./variants"

const list = fromContract(contract.admin.products.list)
const get = fromContract(contract.admin.products.get)
const create = fromContract(contract.admin.products.create)
const update = fromContract(contract.admin.products.update)
const setOptions = fromContract(contract.admin.products.setOptions)
const duplicate = fromContract(contract.admin.products.duplicate)
const remove = fromContract(contract.admin.products.delete)

/**
 * Admin catalog (`/rpc/admin/products/*`): normalized reads scoped to the admin's product policy and
 * draft writes; bulk and variant chains live in their own files.
 */
export const productsRoutes = new Hono<RpcEnv>()
  .post("/labels", guardOf(contract.admin.products.labels), async (c) =>
    c.json(await productLabels(c.var.rpc.platform), 200),
  )
  .post("/usedOptions", guardOf(contract.admin.products.usedOptions), async (c) =>
    c.json(await usedOptions(c.var.rpc.ctx), 200),
  )
  .post("/list", list.guard, list.input, async (c) =>
    c.json(
      await listProducts(c.var.rpc.ctx, {
        ...c.req.valid("json"),
        scope: await adminScope(c.var.rpc, "products"),
      }),
      200,
    ),
  )
  .post("/get", get.guard, get.input, async (c) => {
    const { publicId } = c.req.valid("json")
    const read = async () =>
      getProduct(c.var.rpc.ctx, publicId, await adminScope(c.var.rpc, "products"))
    // Read next to the check, which throws before anything is answered.
    const [product] = await Promise.all([
      read(),
      assertProductAccess(c.var.rpc, contract.admin.products.get, "products", publicId),
    ])
    if (!product) throw new RpcError("NOT_FOUND", { message: "product not found" })
    return c.json(product, 200)
  })
  .post("/create", create.guard, create.input, async (c) => {
    const scope = await productCondition(c.var.rpc)
    const created = await createProduct(c.var.rpc.ctx, c.req.valid("json"), scope)
    return c.json({ ok: true as const, ...created }, 200)
  })
  .post("/setOptions", setOptions.guard, setOptions.input, async (c) => {
    const input = c.req.valid("json")
    await assertProductAccess(
      c.var.rpc,
      contract.admin.products.setOptions,
      "products",
      input.publicId,
    )
    return c.json({ ok: true as const, ...(await setProductOptions(c.var.rpc.ctx, input)) }, 200)
  })
  .post("/update", update.guard, update.input, async (c) => {
    const input = c.req.valid("json")
    await assertProductAccess(c.var.rpc, contract.admin.products.update, "products", input.publicId)
    const updated = await updateProduct(c.var.rpc.ctx, input)
    return c.json({ ok: true as const, ...updated }, 200)
  })
  .post("/duplicate", duplicate.guard, duplicate.input, async (c) => {
    const { publicId } = c.req.valid("json")
    await assertProductAccess(c.var.rpc, contract.admin.products.duplicate, "products", publicId)
    const scope = await productCondition(c.var.rpc)
    const created = await duplicateProduct(c.var.rpc.ctx, { publicId }, scope)
    return c.json({ ok: true as const, ...created }, 200)
  })
  .post("/delete", remove.guard, remove.input, async (c) => {
    const input = c.req.valid("json")
    await assertProductAccess(c.var.rpc, contract.admin.products.delete, "products", input.publicId)
    const deleted = await deleteProduct(c.var.rpc.ctx, input)
    return c.json({ ok: true as const, ...deleted }, 200)
  })
  .route("/variants", variantsRoutes)
  .route("/related", relatedRoutes)
  .route("/media", productMediaRoutes)
  .route("/digital", digitalRoutes)
  .route("/", importRoutes)
  .route("/", bulkRoutes)
