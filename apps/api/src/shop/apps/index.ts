import { contract } from "@openmers/contract"
import { loadLiveCode, shopItems } from "@openmers/core"
import { Hono } from "hono"
import { viewCode } from "../../admin/storeApps/compile"
import { type RpcEnv, shopContext } from "../../rpc/context"
import { shopInput, shopOutput } from "../../rpc/shopRoute"
import { catalogPriceLists, withFeedPrices } from "../catalog/companyPrices"
import { drawView } from "./drawView"
import { checkInput, liveView, runForVisitor } from "./runForVisitor"

const shape = contract.shop.apps
const itemsOut = shopOutput(shape.items)

/** The shop's own apps as visitors meet them (`/rpc/shop/apps/*`). */
export const shopAppsRoutes = new Hono<RpcEnv>()
  .use(shopContext)
  .post("/code", shopInput(shape.code), async (c) => {
    const { app, view } = c.req.valid("json")
    const { app: live, shown } = await liveView(c.var.rpc.platform, app, view)
    return c.json({ ...viewCode(live.files, shown.file), version: live.version }, 200)
  })
  .post("/items", shopInput(shape.items), async (c) => {
    const context = c.var.rpc
    const { ctx, now } = context
    const items = await shopItems(ctx, c.req.valid("json").variants)
    const { lists, overlay } = await catalogPriceLists(context)
    const other = ctx.currency !== ctx.channel.defaultCurrency
    const priced =
      overlay || other ? await withFeedPrices(ctx, items, lists, now, ctx.currency) : items
    return c.json(itemsOut({ items: priced }), 200)
  })
  .post("/run", shopInput(shape.run), async (c) => {
    const context = c.var.rpc
    const { app: key, run, input } = c.req.valid("json")
    checkInput(input)
    const app = await loadLiveCode(context.platform, key)
    return c.json(await runForVisitor(context, app, run, input), 200)
  })
  .post("/view", shopInput(shape.view), async (c) => {
    const context = c.var.rpc
    const { app: key, view, props } = c.req.valid("json")
    checkInput(props)
    const { app, shown } = await liveView(context.platform, key, view)
    const first = shown.load ? await runForVisitor(context, app, shown.load, props) : null
    if (first?.ok === false) {
      return c.json({ tree: null, loaded: null, problem: first.message }, 200)
    }
    const loaded = first?.output ?? null
    const tree = await drawView(context, app, shown.file, first ? { ...props, loaded } : props)
    return c.json({ tree, loaded, problem: null }, 200)
  })
