import { contract, RpcError } from "@openmers/contract"
import {
  isWorthNoting,
  loadLiveCode,
  noteGoodRun,
  StoreAppError,
  shopItems,
  storefrontView,
} from "@openmers/core"
import { Hono } from "hono"
import { viewCode } from "../../admin/storeApps/compile"
import { runFunction } from "../../admin/storeApps/runFunction"
import { backgroundAdminContext } from "../../rpc/background"
import { type RpcEnv, shopContext } from "../../rpc/context"
import { shopInput, shopOutput } from "../../rpc/shopRoute"
import { catalogPriceLists, withFeedPrices } from "../catalog/companyPrices"

const shape = contract.shop.apps
const itemsOut = shopOutput(shape.items)
const RUN_MS = 5000
const MAX_INPUT_CHARS = 20_000

/**
 * The shop's own apps as visitors meet them (`/rpc/shop/apps/*`). A run works with the rights of who applied
 * the app, cut down to its manifest, like one started by an event. Failures are not counted against the
 * app: any visitor could cause them, and ten would stop it.
 */
export const shopAppsRoutes = new Hono<RpcEnv>()
  .use(shopContext)
  .post("/code", shopInput(shape.code), async (c) => {
    const { app, view } = c.req.valid("json")
    const code = await loadLiveCode(c.var.rpc.platform, app)
    const shown = storefrontView(code.manifest, view)
    if (!shown) throw new StoreAppError("NOT_FOUND", "the app does not show this")
    return c.json({ ...viewCode(code.files, shown.file), version: code.version }, 200)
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
    const { platform, ctx, commerce, customer } = c.var.rpc
    const { app: key, run: name, input } = c.req.valid("json")
    if (JSON.stringify(input ?? null).length > MAX_INPUT_CHARS) {
      throw new RpcError("INVALID_INPUT", { message: "too much input" })
    }
    const app = await loadLiveCode(platform, key)
    if (!app.manifest.storefront?.functions.includes(name)) {
      throw new StoreAppError("NOT_FOUND", `visitors cannot run ${name}`)
    }
    const { appliedByAdminId } = app
    const behind =
      appliedByAdminId === null
        ? null
        : await backgroundAdminContext(platform, {
            adminUserId: appliedByAdminId,
            channelId: ctx.channel.id,
            now: ctx.now,
            commerce,
          })
    if (!behind) throw new StoreAppError("OFF", "this app is not available")
    const result = await runFunction(behind, app, {
      name,
      input,
      timeoutMs: RUN_MS,
      unattended: true,
      customer: customer ? { id: customer.publicId } : null,
    })
    if (!result.ok) {
      console.warn(`[storeApp.visitor] ${key}/${name}: ${result.message}`)
      // the app's own words are for the visitor; why the server could not run it is not
      const message = result.error === "FAILED" ? result.message : "the app did not answer"
      return c.json({ ok: false, output: null, message }, 200)
    }
    if (isWorthNoting(app, ctx.now)) await noteGoodRun(platform, { key, kind: "run" }, ctx.now)
    return c.json({ ok: true, output: result.output, message: null }, 200)
  })
