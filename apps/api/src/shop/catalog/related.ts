import { contract } from "@openmers/contract"
import { listRelatedProducts } from "@openmers/core"
import { Hono } from "hono"
import type { RpcEnv } from "../../rpc/context"
import { shopOutput, shopQuery } from "../../rpc/shopRoute"
import { catalogPriceLists, withCardPrices } from "./companyPrices"
import { readOnlyPlatform } from "./readOnlyPlatform"

const shape = contract.shop.catalog.related
const out = shopOutput(shape)

/** `GET /api/catalog/related`: active, channel-visible related tags of a product; empty for unknown. */
export const relatedRoute = new Hono<RpcEnv>().get("/related", shopQuery(shape), async (c) => {
  const context = c.var.rpc
  const ctx = { ...context.ctx, platform: readOnlyPlatform(context.platform) }
  const { product } = c.req.valid("query")
  const page = await listRelatedProducts(ctx, product)
  context.cacheParams.products.push(product)
  for (const item of page.items) context.cacheParams.products.push(item.product)
  const { lists, companyList } = await catalogPriceLists(
    { ...context, ctx },
    c.req.query("company"),
  )
  const marketCurrency = ctx.currency !== ctx.channel.defaultCurrency ? ctx.currency : undefined
  const result =
    marketCurrency !== undefined || companyList
      ? await withCardPrices(ctx, page, lists, context.now, marketCurrency)
      : page
  return c.json(out(result), 200)
})
