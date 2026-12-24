import { contract, RpcError } from "@openmers/contract"
import { setAdminLanguage } from "@openmers/core"
import { Hono } from "hono"
import { fromContract } from "../../rpc/adminRoute"
import type { RpcEnv } from "../../rpc/context"

const changeLanguage = fromContract(contract.admin.auth.changeLanguage)

/** `changeLanguage` (session only): the language the signed-in admin sees the panel in. */
export const changeLanguageRoutes = new Hono<RpcEnv>().post(
  "/changeLanguage",
  changeLanguage.guard,
  changeLanguage.input,
  async (c) => {
    const { admin } = c.var.rpc
    const { platform, now } = c.var.rpc.ctx
    if (!admin) throw new RpcError("UNAUTHENTICATED")
    await setAdminLanguage(platform.db, admin, c.req.valid("json").lang, now)
    return c.json({ ok: true as const }, 200)
  },
)
