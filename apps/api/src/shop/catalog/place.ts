import { contract, RpcError } from "@openmers/contract"
import { findPlace } from "@openmers/core"
import { Hono } from "hono"
import type { RpcEnv } from "../../rpc/context"
import { shopQuery } from "../../rpc/shopRoute"
import { readOnlyPlatform } from "./readOnlyPlatform"

/** `GET /api/catalog/place`: the product or collection a slug names, for addresses without a section. */
export const placeRoute = new Hono<RpcEnv>().get(
  "/place",
  shopQuery(contract.shop.catalog.place),
  async (c) => {
    const context = c.var.rpc
    const ctx = { ...context.ctx, platform: readOnlyPlatform(context.platform) }
    const place = await findPlace(ctx, c.req.valid("query"))
    if (!place) throw new RpcError("NOT_FOUND", { message: "nothing has this slug" })
    return c.json(place, 200)
  },
)
