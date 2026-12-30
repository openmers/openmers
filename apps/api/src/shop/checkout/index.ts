import { contract } from "@openmers/contract"
import {
  checkoutFormFields,
  hasTelegramBot,
  listCheckoutApps,
  resolveOrderCompany,
} from "@openmers/core"
import { Hono } from "hono"
import { type RpcEnv, shopContext } from "../../rpc/context"
import { shopInput, shopOutput } from "../../rpc/shopRoute"
import { currentCart } from "../cart/current"
import { cartView } from "../cart/view"
import { approvalOf, askApproval } from "./approval"
import { issue, redeem } from "./handoff"
import { reserve } from "./reserve"
import { checkoutReturn } from "./return"

const shape = contract.shop.checkout

/** Shop checkout (`/rpc/shop/checkout/*`): reservation, the payment return page and the app handoff. */
export const checkoutRoutes = new Hono<RpcEnv>()
  .use(shopContext)
  .post("/reserve", shopInput(shape.reserve), async (c) =>
    c.json(await reserve(c.var.rpc, c.req.valid("json"), c.get("client")), 200),
  )
  .post("/fields", async (c) => {
    const { platform, ctx } = c.var.rpc
    const langs = [ctx.lang, ctx.channel.defaultLang]
    const [apps, telegram] = await Promise.all([
      listCheckoutApps(platform),
      hasTelegramBot(platform, ctx.channel.id),
    ])
    return c.json({ items: checkoutFormFields(apps, langs), telegram }, 200)
  })
  .post("/cart", shopInput(shape.cart), async (c) => {
    const context = c.var.rpc
    const { company } = c.req.valid("json")
    // same company resolution as reserve, so the shown cart is priced like the order
    const companyId = await resolveOrderCompany(
      context.platform,
      context.customer?.id ?? null,
      company,
    )
    const loaded = await currentCart(context, { companyId })
    const view = await cartView(context, loaded, context.ctx.channel, context.ctx.lang, companyId)
    const approval = await approvalOf(context, loaded, companyId)
    return c.json(shopOutput(shape.cart)({ ...view, approval }), 200)
  })
  .post("/requestApproval", shopInput(shape.requestApproval), async (c) =>
    c.json(await askApproval(c.var.rpc, c.req.valid("json")), 200),
  )
  .post("/return", shopInput(shape.return), async (c) =>
    c.json(await checkoutReturn(c.var.rpc, c.req.valid("json")), 200),
  )
  .post("/handoff/issue", async (c) => c.json(await issue(c.var.rpc), 200))
  .post("/handoff/redeem", shopInput(shape.handoff.redeem), async (c) =>
    c.json(await redeem(c.var.rpc, c.req.valid("json")), 200),
  )
