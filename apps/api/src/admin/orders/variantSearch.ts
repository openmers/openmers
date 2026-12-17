import { contract } from "@openmers/contract"
import { searchOrderVariants } from "@openmers/core"
import { Hono } from "hono"
import { fromContract } from "../../rpc/adminRoute"
import type { RpcEnv } from "../../rpc/context"
import { productCondition } from "../products/access"

const searchVariants = fromContract(contract.admin.orders.searchVariants)

/** Admin order picker search: every channel variant, not only ones with a stock level. */
export const orderVariantSearchRoutes = new Hono<RpcEnv>().post(
  "/searchVariants",
  searchVariants.guard,
  searchVariants.input,
  async (c) => {
    const context = c.var.rpc
    const scoped = await productCondition(context)
    return c.json(
      await searchOrderVariants(
        { platform: context.platform, lang: context.ctx.lang },
        {
          channelId: context.ctx.channel.id,
          lang: context.ctx.lang,
          ...c.req.valid("json"),
          scoped,
        },
      ),
      200,
    )
  },
)
