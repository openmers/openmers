import { contract, RpcError } from "@openmers/contract"
import { canGrant, loadChannels, shopOrigin } from "@openmers/core"
import { Hono } from "hono"
import { guardOf } from "../../rpc/adminRoute"
import type { RpcEnv } from "../../rpc/context"

/** Admin session (`POST /rpc/admin/me`): the signed-in admin, sorted permissions and channel timezone. */
export const meRoutes = new Hono<RpcEnv>().post("/me", guardOf(contract.admin.me), async (c) => {
  const { admin } = c.var.rpc
  // The guard fills the actor for "session" access; reaching here empty is a gate bug.
  if (!admin) throw new RpcError("UNAUTHENTICATED")
  const { publicUrl, storefrontUrl } = c.var.rpc
  const { channel } = c.var.rpc.ctx
  // Products and pages are shared, so every channel's languages can be written.
  const channels = await loadChannels(c.var.rpc.platform)
  const languages = new Set([
    channel.defaultLang,
    ...channel.langs,
    ...channels.flatMap((item) => item.langs),
  ])
  return c.json(
    {
      admin: { id: admin.publicId, name: admin.name, email: admin.email },
      permissions: [...admin.permissions].sort(),
      // Installation-wide state needs `null`-channel grants, like the API gates in `globalAccess.ts`.
      globalPermissions: [...admin.permissions]
        .filter((permission) => canGrant(admin.assignments, [], null, permission))
        .sort(),
      timezone: channel.timezone,
      languages: [...languages],
      storefrontUrl: shopOrigin(channel, { publicUrl, storefrontUrl }) ?? null,
    },
    200,
  )
})
