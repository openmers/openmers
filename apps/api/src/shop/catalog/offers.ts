import { contract } from "@openmers/contract"
import { listShopOffers } from "@openmers/core"
import { Hono } from "hono"
import type { RpcEnv } from "../../rpc/context"
import { shopOutput, shopQuery } from "../../rpc/shopRoute"

const shape = contract.shop.catalog.offers
const out = shopOutput(shape)

/** `GET /api/catalog/offers`: the live sales tools of the channel, such as an announcement banner. */
export const offersRoute = new Hono<RpcEnv>().get("/offers", shopQuery(shape), async (c) => {
  const { channel, platform, now } = c.var.rpc.ctx
  return c.json(out({ items: await listShopOffers(platform, channel.id, now) }), 200)
})
