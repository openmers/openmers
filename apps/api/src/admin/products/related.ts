import { contract, RpcError } from "@openmers/contract"
import { getRelatedProducts, setRelatedProducts } from "@openmers/core"
import { products } from "@openmers/db"
import { and, inArray, isNull, sql } from "drizzle-orm"
import { Hono } from "hono"
import { fromContract } from "../../rpc/adminRoute"
import type { RpcEnv } from "../../rpc/context"
import { assertRecordAccess, type Procedure } from "../accessScope"
import { assertProductAccess, productScope } from "./access"

const procedures = contract.admin.products.related
const get = fromContract(procedures.get)
const set = fromContract(procedures.set)

/** Scope check for existing related targets; missing or archived ids are ignored by the core write. */
async function assertRelatedTargets(
  rpc: RpcEnv["Variables"]["rpc"],
  procedure: Procedure,
  publicId: string,
  relatedProductIds: readonly string[],
): Promise<void> {
  const scope = await productScope(rpc)
  if (scope.kind === "allowAll") return
  const ids = [...new Set(relatedProductIds.map((id) => id.trim()))].filter(
    (id) => id.length > 0 && id !== publicId,
  )
  if (ids.length === 0) return
  const rows = await rpc.platform.db
    .select({ publicId: products.publicId })
    .from(products)
    .where(
      and(
        inArray(products.publicId, ids),
        isNull(products.deletedAt),
        sql`${products.status} <> 'archived'`,
      ),
    )
  await Promise.all(
    rows.map((row) => assertProductAccess(rpc, procedure, "products", row.publicId, scope)),
  )
}

/** Admin product related links (`/rpc/admin/products/related/*`): cross-sell product ids. */
export const relatedRoutes = new Hono<RpcEnv>()
  .post("/get", get.guard, get.input, async (c) => {
    const { publicId } = c.req.valid("json")
    const [ids] = await Promise.all([
      getRelatedProducts(c.var.rpc.ctx, publicId),
      assertProductAccess(c.var.rpc, procedures.get, "products", publicId),
    ])
    if (ids === null) throw new RpcError("NOT_FOUND", { message: "product not found" })
    return c.json({ publicId, relatedProductIds: ids }, 200)
  })
  .post("/set", set.guard, set.input, async (c) => {
    const input = c.req.valid("json")
    await assertProductAccess(c.var.rpc, procedures.set, "products", input.publicId)
    await assertRelatedTargets(c.var.rpc, procedures.set, input.publicId, input.relatedProductIds)
    const result = await setRelatedProducts(c.var.rpc.ctx, input)
    return c.json(result, 200)
  })
