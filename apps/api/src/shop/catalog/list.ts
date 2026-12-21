import { contract } from "@openmers/contract"
import { listFiltered } from "@openmers/core"
import { Hono } from "hono"
import type { RpcEnv } from "../../rpc/context"
import { shopOutput, shopQuery } from "../../rpc/shopRoute"
import { catalogPriceLists, withCardPrices } from "./companyPrices"
import { readOnlyPlatform } from "./readOnlyPlatform"

const shape = contract.shop.catalog.list
const out = shopOutput(shape)

/** `GET /api/catalog/list`: collection page and filtered list from the read model (read session). */
export const listRoute = new Hono<RpcEnv>().get("/list", shopQuery(shape), async (c) => {
  const context = c.var.rpc
  const ctx = { ...context.ctx, platform: readOnlyPlatform(context.platform) }
  const page = await listFiltered(ctx, c.req.valid("query"))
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
