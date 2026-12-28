import { contract, RpcError } from "@openmers/contract"
import { lookupRedirect } from "@openmers/core"
import { Hono } from "hono"
import type { RpcEnv } from "../../rpc/context"
import { shopOutput, shopQuery } from "../../rpc/shopRoute"
import { readOnlyPlatform } from "./readOnlyPlatform"

const shape = contract.shop.catalog.redirect
const out = shopOutput(shape)
const ahead = contract.shop.catalog.pageRedirect

/** `GET /api/catalog/redirect`: a storefront path's redirect target, or 404. Read session only. */
export const redirectRoute = new Hono<RpcEnv>()
  .get("/redirect", shopQuery(shape), async (c) => {
    const context = c.var.rpc
    const ctx = { ...context.ctx, platform: readOnlyPlatform(context.platform) }
    const found = await lookupRedirect(ctx, c.req.valid("query").path)
    if (!found) throw new RpcError("NOT_FOUND", { message: "redirect not found" })
    return c.json(out(found), 200)
  })
  .get("/page-redirect", shopQuery(ahead), async (c) => {
    const context = c.var.rpc
    const ctx = { ...context.ctx, platform: readOnlyPlatform(context.platform) }
    const { path, also } = c.req.valid("query")
    const found = await lookupRedirect(ctx, path, ...(also ? [also] : []))
    return c.json(found ?? { to: null, status: 301 as const }, 200)
  })
