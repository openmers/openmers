import { contract, RpcError } from "@openmers/contract"
import { getProductView, isFinalSale, withReferences } from "@openmers/core"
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
  const [{ lists, overlay }, finalSale] = await Promise.all([
    catalogPriceLists({ ...context, ctx }, c.req.query("company")),
    typeof publicId === "string" &&
      isFinalSale(ctx.platform, { productPublicId: publicId, channelId: ctx.channel.id }),
  ])
  const marketCurrency = ctx.currency !== ctx.channel.defaultCurrency ? ctx.currency : undefined
  const view =
    marketCurrency !== undefined || overlay
      ? await withProductPrices(ctx, product, lists, context.now, marketCurrency)
      : product
  return c.json(out({ product: finalSale ? { ...view, finalSale } : view }), 200)
})
