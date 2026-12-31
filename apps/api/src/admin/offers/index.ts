import { contract, OFFER_CONFIGS, OFFER_KINDS, OFFER_TEMPLATES } from "@openmers/contract"
import {
  createOffer,
  deleteOffer,
  duplicateOffer,
  getOffer,
  listOffers,
  pauseOffer,
  publishOffer,
  updateOffer,
} from "@openmers/core"
import { Hono, type MiddlewareHandler } from "hono"
import { z } from "zod"
import { fromContract } from "../../rpc/adminRoute"
import type { RpcEnv } from "../../rpc/context"
import { purgeShell } from "../../rpc/purgeShell"

const shape = contract.admin.offers
const kinds = fromContract(shape.kinds)
const list = fromContract(shape.list)
const get = fromContract(shape.get)
const create = fromContract(shape.create)
const update = fromContract(shape.update)
const publish = fromContract(shape.publish)
const pause = fromContract(shape.pause)
const duplicate = fromContract(shape.duplicate)
const remove = fromContract(shape.delete)

/** Once saved, the shop reads it anew, and its carts the discounts that came with it. */
const fresh: MiddlewareHandler<RpcEnv> = (c, next) =>
  purgeShell(c, async () => {
    await next()
    if (c.res.ok) c.var.rpc.invalidateCommerce?.()
  })

/** Admin sales tools (`/rpc/admin/offers/*`) of the request's sales channel. */
export const offersRoutes = new Hono<RpcEnv>()
  .post("/kinds", kinds.guard, kinds.input, (c) => {
    const { kind: only } = c.req.valid("json")
    const items = OFFER_KINDS.filter((kind) => !only || kind === only).map((kind) => ({
      kind,
      settings: z.toJSONSchema(OFFER_CONFIGS[kind], { io: "input" }) as Record<string, unknown>,
      templates: OFFER_TEMPLATES[kind](c.var.rpc.ctx.channel.defaultLang),
    }))
    return c.json({ items }, 200)
  })
  .post("/list", list.guard, list.input, async (c) =>
    c.json({ items: await listOffers(c.var.rpc.ctx, c.req.valid("json").kind) }, 200),
  )
  .post("/get", get.guard, get.input, async (c) =>
    c.json(await getOffer(c.var.rpc.ctx, c.req.valid("json").publicId), 200),
  )
  .post("/create", create.guard, create.input, async (c) =>
    c.json(await createOffer(c.var.rpc.ctx, c.req.valid("json")), 200),
  )
  .post("/update", update.guard, update.input, fresh, async (c) =>
    c.json(await updateOffer(c.var.rpc.ctx, c.req.valid("json")), 200),
  )
  .post("/publish", publish.guard, publish.input, fresh, async (c) =>
    c.json(await publishOffer(c.var.rpc.ctx, c.req.valid("json").publicId), 200),
  )
  .post("/pause", pause.guard, pause.input, fresh, async (c) =>
    c.json(await pauseOffer(c.var.rpc.ctx, c.req.valid("json").publicId), 200),
  )
  .post("/duplicate", duplicate.guard, duplicate.input, async (c) =>
    c.json(await duplicateOffer(c.var.rpc.ctx, c.req.valid("json").publicId), 200),
  )
  .post("/delete", remove.guard, remove.input, fresh, async (c) => {
    await deleteOffer(c.var.rpc.ctx, c.req.valid("json").publicId)
    return c.json({ ok: true as const }, 200)
  })
