import { contract } from "@openmers/contract"
import { getCheckoutFields } from "@openmers/core"
import { Hono } from "hono"
import type { RpcEnv } from "../../rpc/context"
import { shopOutput, shopQuery } from "../../rpc/shopRoute"

const shape = contract.shop.catalog.channelInfo
const out = shopOutput(shape)

/** `GET /api/catalog/channel-info`: the resolved channel's code, default language and languages. */
export const channelInfoRoute = new Hono<RpcEnv>().get(
  "/channel-info",
  shopQuery(shape),
  async (c) => {
    const { channel, platform } = c.var.rpc.ctx
    return c.json(
      out({
        code: channel.code,
        defaultLang: channel.defaultLang,
        langs: [...channel.langs],
        checkoutFields: await getCheckoutFields(platform.db, channel.id),
      }),
      200,
    )
  },
)
