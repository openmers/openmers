import { contract, RpcError } from "@openmers/contract"
import { changeAdminEmail } from "@openmers/core"
import { isAPIError } from "better-auth/api"
import { Hono } from "hono"
import { fromContract } from "../../rpc/adminRoute"
import type { RpcEnv } from "../../rpc/context"

const changeEmail = fromContract(contract.admin.auth.changeEmail)

/** `changeEmail` (session only): Better Auth checks the current password, core moves the address. */
export const changeEmailRoutes = new Hono<RpcEnv>().post(
  "/changeEmail",
  changeEmail.guard,
  changeEmail.input,
  async (c) => {
    const input = c.req.valid("json")
    const { admin, adminAuth, reqHeaders } = c.var.rpc
    const { platform, now, requestId, channel } = c.var.rpc.ctx
    // The guard fills the actor for "session" access; reaching here empty is a gate bug.
    if (!admin) throw new RpcError("UNAUTHENTICATED")
    try {
      await adminAuth.api.verifyPassword({
        body: { password: input.currentPassword },
        headers: reqHeaders,
      })
    } catch (error) {
      if (isAPIError(error)) {
        throw new RpcError("INVALID_INPUT", { message: "current password is incorrect" })
      }
      throw error
    }
    const result = await changeAdminEmail(
      platform,
      { admin, email: input.email, channelId: channel.id, requestId },
      now,
    )
    if (!result.ok) throw new RpcError("CONFLICT", { message: "email is already in use" })
    return c.json({ ok: true as const }, 200)
  },
)
