import { PAGES, SHELL } from "@openmers/core"
import type { MiddlewareHandler } from "hono"
import type { RpcEnv } from "./context"

/**
 * For writes that change what every storefront page reads (`catalog/channel-info`: languages,
 * markets, checkout fields, theme) or what the legal texts print: once saved, the cached copies go
 * at once.
 */
export const purgeShell: MiddlewareHandler<RpcEnv> = async (c, next) => {
  await next()
  if (c.res.ok) await c.var.rpc.platform.purge([SHELL, PAGES])
}
