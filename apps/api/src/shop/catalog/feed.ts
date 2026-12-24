import { contract } from "@openmers/contract"
import { productFeed } from "@openmers/core"
import { Hono } from "hono"
import type { RpcEnv } from "../../rpc/context"
import { shopOutput, shopQuery } from "../../rpc/shopRoute"
import { catalogPriceLists, withFeedPrices } from "./companyPrices"
import { readOnlyPlatform } from "./readOnlyPlatform"

const shape = contract.shop.catalog.feed
const out = shopOutput(shape)

/** `GET /api/catalog/feed`: one page of products for shopping sites, an item per variant. */
export const feedRoute = new Hono<RpcEnv>().get("/feed", shopQuery(shape), async (c) => {
  const context = c.var.rpc
  const ctx = { ...context.ctx, platform: readOnlyPlatform(context.platform) }
  const page = await productFeed(ctx, c.req.valid("query"))
  const { lists, overlay } = await catalogPriceLists({ ...context, ctx, customer: undefined })
  if (overlay) page.items = await withFeedPrices(ctx, page.items, lists, context.now)
  return c.json(out(page), 200)
})
