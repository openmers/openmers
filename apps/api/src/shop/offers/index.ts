import { contract } from "@openmers/contract"
import { findShopOffer, recordOfferEvent, signUpOffer } from "@openmers/core"
import { Hono } from "hono"
import { type RpcEnv, shopContext } from "../../rpc/context"
import { shopInput } from "../../rpc/shopRoute"
import { afterRoutes } from "./after"

const shape = contract.shop.offers

/** Sales tools of the shop (`/rpc/shop/offers/*`); the live ones are in `GET /api/catalog/offers`. */
export const shopOffersRoutes = new Hono<RpcEnv>()
  .use(shopContext)
  .route("/", afterRoutes)
  .post("/preview", shopInput(shape.preview), async (c) => {
    const { id, config } = c.req.valid("json")
    return c.json({ item: await findShopOffer(c.var.rpc.ctx, id, config) }, 200)
  })
  .post("/signUp", shopInput(shape.signUp), async (c) => {
    const { ctx, customer } = c.var.rpc
    const { id: publicId, ...given } = c.req.valid("json")
    const answer = await signUpOffer(ctx, {
      publicId,
      ...given,
      customerId: customer?.id,
    })
    return c.json(answer, 200)
  })
  .post("/record", shopInput(shape.record), async (c) => {
    const { platform, ctx } = c.var.rpc
    const { id: publicId, event } = c.req.valid("json")
    await recordOfferEvent(platform, { channelId: ctx.channel.id, publicId, event }, ctx.now)
    return c.json({ ok: true as const }, 200)
  })
