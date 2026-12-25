import { contract } from "@openmers/contract"
import { currentSender, readGoals, readSetupChecklist } from "@openmers/core"
import { Hono } from "hono"
import { guardOf } from "../../rpc/adminRoute"
import type { RpcEnv } from "../../rpc/context"

const { onboarding } = contract.admin

/** Admin onboarding (`/rpc/admin/onboarding/*`): first-run steps and ways to grow, per channel. */
export const onboardingRoutes = new Hono<RpcEnv>()
  .post("/checklist", guardOf(onboarding.checklist), async (c) =>
    c.json(
      await readSetupChecklist(c.var.rpc.ctx.platform, {
        channelId: c.var.rpc.ctx.channel.id,
        emailConfigured: Boolean(await currentSender(c.var.rpc.platform, c.var.rpc.notify)),
      }),
      200,
    ),
  )
  .post("/goals", guardOf(onboarding.goals), async (c) =>
    c.json({ goals: await readGoals(c.var.rpc.platform, c.var.rpc.ctx.channel) }, 200),
  )
