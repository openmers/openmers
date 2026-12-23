import type { Context } from "hono"
import { Hono } from "hono"
import type { AppEnv } from "../http/env"
import { apiError } from "../http/errors"
import { mcpRoute } from "../mcp"
import { payLinkRoute } from "../shop/checkout/payLink"
import { restApp, rpcApp } from "./index"

type MountedEnv = { Variables: AppEnv["Variables"]; Bindings: AppEnv["Variables"] }

/**
 * `/api` and `/rpc` with a router of their own, built once per process. A Worker builds the shell
 * (`createApp`) on every request; copying these hundreds of routes into it cost milliseconds of CPU.
 */
const mounted = new Hono<MountedEnv>()
  .use("*", async (c, next) => {
    for (const [name, value] of Object.entries(c.env)) c.set(name as "requestId", value as string)
    await next()
  })
  .all("/api/mcp", mcpRoute)
  .route("/api/pay", payLinkRoute as unknown as Hono<MountedEnv>)
  .route("/api", restApp)
  .route("/rpc", rpcApp)

mounted.notFound((c) => apiError(c as unknown as Context<AppEnv>, 404, "NOT_FOUND"))
// The shell logs unexpected errors and writes the generic 500.
mounted.onError((error) => {
  throw error
})

/** Hands a request to the shared routes together with the shell's request variables. */
export const serveMounted = (c: Context<AppEnv>) => mounted.fetch(c.req.raw, { ...c.var })
