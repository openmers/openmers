import { contract } from "@openmers/contract"
import { currentSender, readSetupChecklist } from "@openmers/core"
import { Hono } from "hono"
import { guardOf } from "../../rpc/adminRoute"
import type { RpcEnv } from "../../rpc/context"

/**
 * Admin onboarding (`/rpc/admin/onboarding/checklist`): first-run setup steps for the request channel.
 */
export const onboardingRoutes = new Hono<RpcEnv>().post(
  "/checklist",
  guardOf(contract.admin.onboarding.checklist),
  async (c) =>
    c.json(
      await readSetupChecklist(c.var.rpc.ctx.platform, {
        channelId: c.var.rpc.ctx.channel.id,
        emailConfigured: Boolean(await currentSender(c.var.rpc.platform, c.var.rpc.notify)),
      }),
      200,
    ),
)
