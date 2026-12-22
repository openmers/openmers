import { contract } from "@openmers/contract"
import { setShippingAddress } from "@openmers/core"
import { Hono } from "hono"
import { fromContract } from "../../rpc/adminRoute"
import type { RpcEnv } from "../../rpc/context"
import { channelAddressChecker } from "../../shop/cart/checkoutAddress"
import { adminCtx } from "../commerceCtx"
import { assertOrderAccess } from "../orderAccess"

const set = fromContract(contract.admin.orders.setShippingAddress)

/** `/rpc/admin/orders/setShippingAddress`: the same address rules as checkout. */
export const orderAddressRoutes = new Hono<RpcEnv>().post(
  "/setShippingAddress",
  set.guard,
  set.input,
  async (c) => {
    const context = c.var.rpc
    const input = c.req.valid("json")
    await assertOrderAccess(context, input.id)
    const { ctx } = await adminCtx(context)
    const check = await channelAddressChecker(context.platform.db, ctx.channelId)
    await setShippingAddress(ctx, { orderPublicId: input.id, address: check(input.address) })
    return c.json({ ok: true as const }, 200)
  },
)
