import { contract, RpcError } from "@openmers/contract"
import {
  loadLowStockThreshold,
  rebuildReports,
  reportLowStock,
  reportNewReturning,
  reportOverview,
  reportPaymentMethods,
  reportTaxSummary,
  reportTopCustomers,
  reportTopProducts,
  startReportExport,
  withScope,
} from "@openmers/core"
import { orders } from "@openmers/db"
import { and } from "drizzle-orm"
import { Hono } from "hono"
import { fromContract } from "../../rpc/adminRoute"
import type { ApiContext } from "../../rpc/base"
import type { RpcEnv } from "../../rpc/context"
import { adminScope } from "../accessScope"
import { customerCondition, customerScope } from "../customers/access"

const overview = fromContract(contract.admin.reports.overview)
const topProducts = fromContract(contract.admin.reports.topProducts)
const lowStock = fromContract(contract.admin.reports.lowStock)
const topCustomers = fromContract(contract.admin.reports.topCustomers)
const paymentMethods = fromContract(contract.admin.reports.paymentMethods)
const newReturning = fromContract(contract.admin.reports.newReturning)
const taxSummary = fromContract(contract.admin.reports.taxSummary)
const rebuild = fromContract(contract.admin.reports.rebuild)
const exportReport = fromContract(contract.admin.reports.export)

/** The admin's `orders` record policy as a condition on `orders`, `undefined` without one. */
const orderCondition = async (context: ApiContext) =>
  withScope(await adminScope(context, "orders"), { table: orders }).where

/** Pre-aggregated stats tables have no order rows to filter, so a restricted admin is refused. */
async function assertUnscopedOrders(context: ApiContext): Promise<void> {
  if ((await adminScope(context, "orders")).kind !== "allowAll") throw new RpcError("FORBIDDEN")
}

/** Admin reports (`/rpc/admin/reports/*`): reads and rebuild scoped to the request channel. */
export const reportsRoutes = new Hono<RpcEnv>()
  .post("/overview", overview.guard, overview.input, async (c) => {
    const context = c.var.rpc
    await assertUnscopedOrders(context)
    return c.json(
      await reportOverview(context.platform, context.ctx.channel.id, c.req.valid("json")),
      200,
    )
  })
  .post("/topProducts", topProducts.guard, topProducts.input, async (c) => {
    const context = c.var.rpc
    await assertUnscopedOrders(context)
    return c.json(
      await reportTopProducts(context.platform, context.ctx.channel.id, {
        ...c.req.valid("json"),
        lang: context.ctx.lang,
      }),
      200,
    )
  })
  .post("/lowStock", lowStock.guard, lowStock.input, async (c) => {
    const context = c.var.rpc
    const input = c.req.valid("json")
    const threshold =
      input.threshold ?? (await loadLowStockThreshold(context.platform.db, context.ctx.channel.id))
    return c.json(
      await reportLowStock(context.platform, context.ctx.channel.id, {
        ...input,
        threshold,
        lang: context.ctx.lang,
      }),
      200,
    )
  })
  .post("/topCustomers", topCustomers.guard, topCustomers.input, async (c) => {
    const context = c.var.rpc
    return c.json(
      await reportTopCustomers(
        context.platform,
        context.ctx.channel.id,
        c.req.valid("json"),
        and(customerCondition(await customerScope(context)), await orderCondition(context)),
      ),
      200,
    )
  })
  .post("/paymentMethods", paymentMethods.guard, paymentMethods.input, async (c) => {
    const context = c.var.rpc
    return c.json(
      await reportPaymentMethods(
        context.platform,
        context.ctx.channel.id,
        c.req.valid("json"),
        await orderCondition(context),
      ),
      200,
    )
  })
  .post("/newReturning", newReturning.guard, newReturning.input, async (c) => {
    const context = c.var.rpc
    return c.json(
      await reportNewReturning(
        context.platform,
        context.ctx.channel.id,
        c.req.valid("json"),
        await orderCondition(context),
      ),
      200,
    )
  })
  .post("/taxSummary", taxSummary.guard, taxSummary.input, async (c) => {
    const context = c.var.rpc
    return c.json(
      await reportTaxSummary(
        context.platform,
        context.ctx.channel.id,
        c.req.valid("json"),
        await orderCondition(context),
      ),
      200,
    )
  })
  .post("/rebuild", rebuild.guard, rebuild.input, async (c) => {
    const context = c.var.rpc
    await rebuildReports({
      platform: context.platform,
      channelId: context.ctx.channel.id,
      now: context.now,
      actor: context.ctx.actor,
      requestId: context.ctx.requestId,
    })
    return c.json(true as const, 200)
  })
  .post("/export", exportReport.guard, exportReport.input, async (c) => {
    const context = c.var.rpc
    const input = c.req.valid("json")
    // The job runs later without the admin's record policies, so a policy refuses the kinds that
    // carry its rows rather than export rows outside it; the job re-checks before it reads.
    if (
      (input.kind === "customers" || input.kind === "orders" || input.kind === "top_customers") &&
      (await customerScope(context)).kind !== "allowAll"
    ) {
      throw new RpcError("FORBIDDEN")
    }
    if (input.kind === "orders" || input.kind === "order_lines" || input.kind === "top_customers") {
      await assertUnscopedOrders(context)
    }
    await startReportExport(
      {
        platform: context.platform,
        channelId: context.ctx.channel.id,
        now: context.now,
        actor: context.ctx.actor,
        requestId: context.ctx.requestId,
        hasEmailProvider: Boolean(context.notify?.email),
        permissions: context.ctx.actor.permissions,
      },
      input,
    )
    return c.json({ queued: true as const }, 200)
  })
