import { contract } from "@openmers/contract"
import { getWishlistSettings, setWishlistEnabled } from "@openmers/core"
import { Hono } from "hono"
import { fromContract, guardOf } from "../../rpc/adminRoute"
import type { RpcEnv } from "../../rpc/context"
import { assertGlobalAccess } from "../globalAccess"

const settingsGet = guardOf(contract.admin.wishlist.settings.get)
const settingsUpdate = fromContract(contract.admin.wishlist.settings.update)

/** Favourites built-in app (`/rpc/admin/wishlist/*`): the store-wide on/off flag. */
export const wishlistRoutes = new Hono<RpcEnv>()
  .post("/settings/get", settingsGet, async (c) =>
    c.json(await getWishlistSettings(c.var.rpc.platform.db), 200),
  )
  .post("/settings/update", settingsUpdate.guard, settingsUpdate.input, async (c) => {
    const rpc = c.var.rpc
    // One switch for the whole installation, not per channel.
    assertGlobalAccess(rpc, contract.admin.wishlist.settings.update)
    const actor = rpc.ctx.actor
    const auditActor =
      actor.type === "admin" || actor.type === "app" || actor.type === "apiKey"
        ? { type: actor.type, id: actor.id }
        : { type: "system" as const }
    const enabled = c.req.valid("json").enabled
    return c.json(await setWishlistEnabled(rpc.platform, enabled, rpc.now, auditActor), 200)
  })
