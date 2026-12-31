import { contract } from "@openmers/contract"
import { listShopOffers } from "@openmers/core"
import { Hono } from "hono"
import type { RpcEnv } from "../../rpc/context"
import { shopOutput, shopQuery } from "../../rpc/shopRoute"

const shape = contract.shop.catalog.offers
const out = shopOutput(shape)

/** `GET /api/catalog/offers`: the live sales tools of the channel, such as an announcement banner. */
export const offersRoute = new Hono<RpcEnv>().get("/offers", shopQuery(shape), async (c) => {
  const { ctx } = c.var.rpc
  return c.json(out({ items: await listShopOffers(ctx, ctx.now) }), 200)
})
