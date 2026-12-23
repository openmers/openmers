import { contract, RpcError } from "@openmers/contract"
import { getProductView, withReferences } from "@openmers/core"
import { Hono } from "hono"
import type { RpcEnv } from "../../rpc/context"
import { shopOutput, shopQuery } from "../../rpc/shopRoute"
import { catalogPriceLists, withProductPrices } from "./companyPrices"
import { readOnlyPlatform } from "./readOnlyPlatform"

const shape = contract.shop.catalog.product
const out = shopOutput(shape)

/** `GET /api/catalog/product`: one `product_view` row (read session); unknown/unpublished/other channel 404. */
export const productRoute = new Hono<RpcEnv>().get("/product", shopQuery(shape), async (c) => {
  const context = c.var.rpc
  const ctx = { ...context.ctx, platform: readOnlyPlatform(context.platform) }
  const stored = await getProductView(ctx, c.req.valid("query").slug)
  if (!stored) throw new RpcError("NOT_FOUND", { message: "product not found" })
  const product = await withReferences(ctx, stored, context.now)
  const publicId = product.product
  if (typeof publicId === "string") context.cacheParams.products.push(publicId)
  const { lists, ownLists } = await catalogPriceLists({ ...context, ctx }, c.req.query("company"))
  const marketCurrency = ctx.currency !== ctx.channel.defaultCurrency ? ctx.currency : undefined
  const view =
    marketCurrency !== undefined || ownLists
      ? await withProductPrices(ctx, product, lists, context.now, marketCurrency)
      : product
  return c.json(out({ product: view }), 200)
})
