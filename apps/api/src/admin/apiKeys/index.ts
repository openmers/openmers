import { contract } from "@openmers/contract"
import { createApiKey, listApiKeys, revokeApiKey } from "@openmers/core"
import { Hono } from "hono"
import { fromContract, guardOf } from "../../rpc/adminRoute"
import type { RpcEnv } from "../../rpc/context"
import { accessCtx } from "../admins/ctx"

const create = fromContract(contract.admin.apiKeys.create)
const revoke = fromContract(contract.admin.apiKeys.revoke)

/**
 * Machine API keys (`/rpc/admin/apiKeys/*`) over `core`: issue, list and revoke. Presenting a key as
 * a bearer credential is handled by the admin guard (`rpc/adminGuard.ts`).
 */
export const apiKeysRoutes = new Hono<RpcEnv>()
  .post("/list", guardOf(contract.admin.apiKeys.list), async (c) => {
    const { admin, apiKey, ctx } = c.var.rpc
    const assignments = (admin ?? apiKey)?.assignments ?? []
    return c.json(await listApiKeys(ctx.platform, assignments), 200)
  })
  .post("/create", create.guard, create.input, async (c) =>
    c.json(
      { ok: true as const, ...(await createApiKey(accessCtx(c.var.rpc), c.req.valid("json"))) },
      200,
    ),
  )
  .post("/revoke", revoke.guard, revoke.input, async (c) => {
    await revokeApiKey(accessCtx(c.var.rpc), c.req.valid("json"))
    return c.json({ ok: true as const }, 200)
  })
