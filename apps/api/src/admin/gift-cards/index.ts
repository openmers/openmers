import { contract } from "@openmers/contract"
import {
  createGiftCard,
  listGiftCards,
  shopOrigin,
  updateGiftCard,
  voidGiftCard,
} from "@openmers/core"
import { Hono } from "hono"
import { fromContract } from "../../rpc/adminRoute"
import type { RpcEnv } from "../../rpc/context"
import { adminCtx } from "../commerceCtx"

const create = fromContract(contract.admin.giftCards.create)
const list = fromContract(contract.admin.giftCards.list)
const update = fromContract(contract.admin.giftCards.update)
const voidCard = fromContract(contract.admin.giftCards.void)

/** Admin gift cards (`/rpc/admin/giftCards/*`): thin handlers over `core`, scoped to the channel. */
export const giftCardsRoutes = new Hono<RpcEnv>()
  .post("/create", create.guard, create.input, async (c) => {
    const input = c.req.valid("json")
    const { ctx } = await adminCtx(c.var.rpc)
    const { channel } = c.var.rpc.ctx
    const origin = shopOrigin(channel, c.var.rpc)
    const result = await createGiftCard(ctx.platform, {
      amount: input.amount,
      currency: input.currency?.toUpperCase() ?? c.var.rpc.ctx.currency,
      note: input.note ?? null,
      expiresAt: input.expiresAt ?? null,
      channelId: ctx.channelId,
      actor: ctx.actor,
      now: ctx.now,
      requestId: ctx.requestId,
      sendTo: input.sendTo && {
        ...input.sendTo,
        lang: channel.defaultLang,
        url: origin && `${origin}/account`,
      },
    })
    return c.json(result, 200)
  })
  .post("/update", update.guard, update.input, async (c) => {
    const { id, ...patch } = c.req.valid("json")
    const { ctx } = await adminCtx(c.var.rpc)
    return c.json({ giftCard: await updateGiftCard(ctx, { publicId: id, ...patch }) }, 200)
  })
  .post("/list", list.guard, list.input, async (c) => {
    const { q } = c.req.valid("json")
    const items = await listGiftCards(c.var.rpc.platform, {
      channelId: c.var.rpc.ctx.channel.id,
      q,
    })
    return c.json({ items }, 200)
  })
  .post("/void", voidCard.guard, voidCard.input, async (c) => {
    const { id } = c.req.valid("json")
    const { ctx } = await adminCtx(c.var.rpc)
    const giftCard = await voidGiftCard(ctx.platform, {
      publicId: id,
      channelId: ctx.channelId,
      actor: ctx.actor,
      now: ctx.now,
      requestId: ctx.requestId,
    })
    return c.json({ giftCard }, 200)
  })
