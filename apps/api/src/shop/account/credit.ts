import { contract } from "@openmers/contract"
import { getBalance, listEntries } from "@openmers/core"
import { Hono } from "hono"
import { type RpcEnv, shopContext } from "../../rpc/context"
import { shopInput } from "../../rpc/shopRoute"
import { requireCustomer } from "./requireCustomer"

const shape = contract.shop.account.credit

/** The session customer's own store credit balance (`/rpc/shop/account/credit/get`). */
export const creditRoutes = new Hono<RpcEnv>()
  .use(shopContext)
  .post("/get", shopInput(shape.get), async (c) => {
    const context = c.var.rpc
    const customer = requireCustomer(context)
    const currency = (c.req.valid("json").currency ?? context.ctx.currency).toUpperCase()
    const balance = await getBalance(context.platform, customer.id, currency)
    return c.json({ balance, currency }, 200)
  })
  .post("/history", shopInput(shape.history), async (c) => {
    const context = c.var.rpc
    const customer = requireCustomer(context)
    const currency = (c.req.valid("json").currency ?? context.ctx.currency).toUpperCase()
    const rows = await listEntries(context.platform, customer.id, currency, 20)
    const entries = rows.map((row) => ({
      amount: row.amount,
      currency: row.currency,
      reason: row.reason,
      createdAt: row.createdAt,
    }))
    return c.json({ entries }, 200)
  })
