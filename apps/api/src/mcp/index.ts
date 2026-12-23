import { RpcError } from "@openmers/contract"
import type { Context } from "hono"
import type { AppEnv } from "../http/env"
import { apiKeyActor } from "../rpc/adminGuard"
import { type ApiContext, buildRequestCtx, errorStatusMap } from "../rpc/base"
import {
  discovered,
  INVALID_PARAMS,
  INVALID_REQUEST,
  initialized,
  type McpFailure,
  METHOD_NOT_FOUND,
  PARSE_ERROR,
  readMessage,
  readVersion,
} from "./protocol"
import { callTool, listTools } from "./tools"

/** A web page of another site must not reach a shop on this machine (DNS rebinding). */
function foreignOrigin(c: Context): boolean {
  const origin = c.req.header("origin")
  if (origin === undefined) return false
  const host = c.req.header("host") ?? new URL(c.req.url).host
  return !URL.canParse(origin) || new URL(origin).host !== host
}

/**
 * `POST /api/mcp`: the shop's tools for outside agents, behind a machine API key. Every request stands
 * alone, so any server process or Worker can answer it.
 */
export async function mcpRoute(c: Context<{ Variables: AppEnv["Variables"] }>): Promise<Response> {
  if (c.req.method !== "POST") return c.body(null, 405, { allow: "POST" })
  const fail = (status: number, error: McpFailure, id: string | number | null = null) =>
    c.json({ jsonrpc: "2.0", id, error }, status as 400)
  if (foreignOrigin(c)) return fail(403, { code: INVALID_REQUEST, message: "foreign origin" })

  const initial = { ...c.var.apiContext, api: "admin" as const }
  const context: ApiContext = { ...initial, ctx: buildRequestCtx(initial), ctxLoaded: true }
  let key: Awaited<ReturnType<typeof apiKeyActor>>
  try {
    key = await apiKeyActor(context.platform, context.ctx, c.req.header("authorization") ?? "")
  } catch (error) {
    if (!(error instanceof RpcError)) throw error
    if (error.code === "UNAUTHENTICATED") c.header("www-authenticate", "Bearer")
    const status = errorStatusMap[error.code] ?? 500
    return fail(status, { code: INVALID_REQUEST, message: error.code })
  }

  let body: unknown
  try {
    body = await c.req.json()
  } catch {
    return fail(400, { code: PARSE_ERROR, message: "the body is not JSON" })
  }
  const message = readMessage(body)
  if (!message) return fail(400, { code: INVALID_REQUEST, message: "not one JSON-RPC message" })
  const { id, method, params } = message
  if (id === null) return c.body(null, 202)
  const version = readVersion(message, (name) => c.req.header(name))
  if ("code" in version) return fail(400, version, id)

  const reply = (result: object) =>
    c.json({
      jsonrpc: "2.0",
      id,
      result: version.current ? { resultType: "complete", ...result } : result,
    })
  if (method === "server/discover") return reply(discovered())
  if (method === "tools/list") {
    const cache = version.current ? { ttlMs: 300_000, cacheScope: "private" } : {}
    return reply({ ...listTools(key), ...cache })
  }
  if (method === "tools/call") {
    const result = await callTool(context, key, String(params.name), params.arguments)
    if (result) return reply(result)
    return fail(version.current ? 400 : 200, { code: INVALID_PARAMS, message: "Unknown tool" }, id)
  }
  if (!version.current && method === "initialize") return reply(initialized(params))
  if (!version.current && method === "ping") return reply({})
  // An older client reads a 404 as "session lost", so only the current version gets one.
  const unknown = { code: METHOD_NOT_FOUND, message: "Method not found" }
  return fail(version.current ? 404 : 200, unknown, id)
}
