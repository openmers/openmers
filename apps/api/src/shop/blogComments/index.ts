import { contract, RpcError } from "@openmers/contract"
import { listApprovedComments, submitComment } from "@openmers/core"
import { Hono } from "hono"
import { type RpcEnv, shopContext } from "../../rpc/context"
import { shopInput, shopOutput } from "../../rpc/shopRoute"

const shape = contract.shop.blogComments
const listOut = shopOutput(shape.list)
const createOut = shopOutput(shape.create)

/** Blog comments (`/rpc/shop/blogComments/*`): public reads and submissions gated by the channel setting. */
export const blogCommentsRoutes = new Hono<RpcEnv>()
  .use(shopContext)
  .post("/list", shopInput(shape.list), async (c) => {
    const context = c.var.rpc
    const page = await listApprovedComments(context.platform, {
      channelId: context.ctx.channel.id,
      postId: c.req.valid("json").postId,
      now: context.ctx.now,
    })
    return c.json(listOut(page), 200)
  })
  .post("/create", shopInput(shape.create), async (c) => {
    const context = c.var.rpc
    const ip = context.reqHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() || "anon"
    const limit = await context.platform.rateLimit(`blogComment:${ip}`)
    if (!limit.ok) throw new RpcError("RATE_LIMITED", { message: "too many comments" })
    const created = await submitComment(
      context.platform,
      { ...c.req.valid("json"), channelId: context.ctx.channel.id },
      context.ctx.now,
    )
    return c.json(createOut(created), 200)
  })
