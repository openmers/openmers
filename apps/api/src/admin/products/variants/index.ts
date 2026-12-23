import { contract } from "@openmers/contract"
import {
  addVariant,
  CatalogError,
  changeUnitFactor,
  removeVariant,
  setVariantComponents,
  updateVariant,
} from "@openmers/core"
import { Hono } from "hono"
import { fromContract } from "../../../rpc/adminRoute"
import type { RpcEnv } from "../../../rpc/context"
import { assertProductAccess, productDenial, productScope } from "../access"

const create = fromContract(contract.admin.products.variants.create)
const update = fromContract(contract.admin.products.variants.update)
const updateMany = fromContract(contract.admin.products.variants.updateMany)
const remove = fromContract(contract.admin.products.variants.remove)
const setComponents = fromContract(contract.admin.products.variants.setComponents)
const changeFactor = fromContract(contract.admin.products.variants.changeUnitFactor)

/**
 * Admin product variants (`/rpc/admin/products/variants/*`): add, patch, delete, change the unit
 * factor of one variant or make it a set of others.
 */
export const variantsRoutes = new Hono<RpcEnv>()
  .post("/create", create.guard, create.input, async (c) => {
    const input = c.req.valid("json")
    await assertProductAccess(
      c.var.rpc,
      contract.admin.products.variants.create,
      "products",
      input.productPublicId,
    )
    const created = await addVariant(c.var.rpc.ctx, input)
    return c.json({ ok: true as const, ...created }, 200)
  })
  .post("/update", update.guard, update.input, async (c) => {
    const input = c.req.valid("json")
    await assertProductAccess(
      c.var.rpc,
      contract.admin.products.variants.update,
      "variants",
      input.publicId,
    )
    const updated = await updateVariant(c.var.rpc.ctx, input)
    return c.json({ ok: true as const, ...updated }, 200)
  })
  .post("/updateMany", updateMany.guard, updateMany.input, async (c) => {
    const results = []
    const scope = await productScope(c.var.rpc)
    const procedure = contract.admin.products.variants.updateMany
    for (const [index, item] of c.req.valid("json").items.entries()) {
      const denial = await productDenial(c.var.rpc, procedure, "variants", item.publicId, scope)
      if (denial) {
        results.push({ ok: false as const, index, code: denial })
        continue
      }
      try {
        const updated = await updateVariant(c.var.rpc.ctx, item)
        results.push({ ok: true as const, index, value: { ok: true as const, ...updated } })
      } catch (error) {
        if (!(error instanceof CatalogError)) throw error
        results.push({ ok: false as const, index, code: error.code, message: error.message })
      }
    }
    return c.json(results, 200)
  })
  .post("/remove", remove.guard, remove.input, async (c) => {
    const input = c.req.valid("json")
    await assertProductAccess(
      c.var.rpc,
      contract.admin.products.variants.remove,
      "variants",
      input.publicId,
    )
    const removed = await removeVariant(c.var.rpc.ctx, input)
    return c.json({ ok: true as const, ...removed }, 200)
  })
  .post("/setComponents", setComponents.guard, setComponents.input, async (c) => {
    const input = c.req.valid("json")
    for (const id of [input.variantId, ...input.components.map((item) => item.variantId)]) {
      await assertProductAccess(
        c.var.rpc,
        contract.admin.products.variants.setComponents,
        "variants",
        id,
      )
    }
    const updated = await setVariantComponents(c.var.rpc.ctx, input)
    return c.json({ ok: true as const, ...updated }, 200)
  })
  .post("/changeUnitFactor", changeFactor.guard, changeFactor.input, async (c) => {
    const input = c.req.valid("json")
    await assertProductAccess(
      c.var.rpc,
      contract.admin.products.variants.changeUnitFactor,
      "variants",
      input.variantId,
    )
    await changeUnitFactor(c.var.rpc.ctx, {
      variantPublicId: input.variantId,
      unitFactor: input.unitFactor,
    })
    return c.json({ ok: true as const }, 200)
  })
