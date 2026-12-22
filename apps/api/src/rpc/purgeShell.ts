import { SHELL } from "@openmers/core"
import type { MiddlewareHandler } from "hono"
import type { RpcEnv } from "./context"

/**
 * For writes that change what every storefront page reads (`catalog/channel-info`: languages,
 * markets, checkout fields, theme): once saved, the cached copy goes at once.
 */
export const purgeShell: MiddlewareHandler<RpcEnv> = async (c, next) => {
  await next()
  if (c.res.ok) await c.var.rpc.platform.purge([SHELL])
}
