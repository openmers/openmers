import { contract } from "@openmers/contract"
import { reportBreakdown, reportSearches, withScope } from "@openmers/core"
import { orders } from "@openmers/db"
import { Hono } from "hono"
import { fromContract } from "../../rpc/adminRoute"
import type { RpcEnv } from "../../rpc/context"
import { adminScope } from "../accessScope"

const breakdown = fromContract(contract.admin.reports.breakdown)
const searches = fromContract(contract.admin.reports.searches)

export const breakdownRoutes = new Hono<RpcEnv>()
  .post("/breakdown", breakdown.guard, breakdown.input, async (c) => {
    const { platform, ctx } = c.var.rpc
    const scoped = withScope(await adminScope(c.var.rpc, "orders"), { table: orders }).where
    return c.json(await reportBreakdown(platform, ctx.channel.id, c.req.valid("json"), scoped), 200)
  })
  .post("/searches", searches.guard, searches.input, async (c) => {
    const { platform, ctx } = c.var.rpc
    return c.json(await reportSearches(platform, ctx.channel.id, c.req.valid("json")), 200)
  })
