import { contract } from "@openmers/contract"
import { previewRule } from "@openmers/core"
import { Hono } from "hono"
import { fromContract } from "../../rpc/adminRoute"
import type { RpcEnv } from "../../rpc/context"
import { customerCondition, customerScope } from "./access"
import { customerSummary } from "./view"

const preview = fromContract(contract.admin.customers.groups.previewRule)

/** Admin customer groups (`/rpc/admin/customers/groups/*`): same channel + record policy as the list. */
export const groupsRoutes = new Hono<RpcEnv>().post(
  "/previewRule",
  preview.guard,
  preview.input,
  async (c) => {
    const result = await previewRule(c.var.rpc.platform, {
      rule: c.req.valid("json").rule,
      channelId: c.var.rpc.ctx.channel.id,
      now: c.var.rpc.ctx.now,
      scoped: customerCondition(await customerScope(c.var.rpc)),
    })
    return c.json({ count: result.count, sample: result.sample.map(customerSummary) }, 200)
  },
)
