import { contract, RpcError } from "@openmers/contract"
import {
  currentSender,
  downloadReportCsv,
  type ExportKind,
  isExportKind,
  liveVisits,
  loadLowStockThreshold,
  REPORT_EXPORT_DOWNLOAD_MAX_ROWS,
  ReportExportError,
  rebuildReports,
  reportLowStock,
  reportNewReturning,
  reportOverview,
  reportPaymentMethods,
  reportProfit,
  reportTaxSummary,
  reportTopCustomers,
  reportTopProducts,
  reportVisits,
  startReportExport,
  withScope,
} from "@openmers/core"
import { orders } from "@openmers/db"
import { and } from "drizzle-orm"
import { Hono } from "hono"
import { fromContract, requirePermission } from "../../rpc/adminRoute"
import type { ApiContext } from "../../rpc/base"
import type { RpcEnv } from "../../rpc/context"
import { adminScope } from "../accessScope"
import { customerCondition, customerScope } from "../customers/access"
import { breakdownRoutes } from "./breakdown"

const overview = fromContract(contract.admin.reports.overview)
const topProducts = fromContract(contract.admin.reports.topProducts)
const lowStock = fromContract(contract.admin.reports.lowStock)
const topCustomers = fromContract(contract.admin.reports.topCustomers)
const paymentMethods = fromContract(contract.admin.reports.paymentMethods)
const newReturning = fromContract(contract.admin.reports.newReturning)
const taxSummary = fromContract(contract.admin.reports.taxSummary)
const visits = fromContract(contract.admin.reports.visits)
const live = fromContract(contract.admin.reports.live)
const profit = fromContract(contract.admin.reports.profit)
const rebuild = fromContract(contract.admin.reports.rebuild)
const exportReport = fromContract(contract.admin.reports.export)

/** The admin's `orders` record policy as a condition on `orders`, `undefined` without one. */
const orderCondition = async (context: ApiContext) =>
  withScope(await adminScope(context, "orders"), { table: orders }).where

/** Pre-aggregated stats tables have no order rows to filter, so a restricted admin is refused. */
async function assertUnscopedOrders(context: ApiContext): Promise<void> {
  if ((await adminScope(context, "orders")).kind !== "allowAll") throw new RpcError("FORBIDDEN")
}

/**
 * The record-policy checks shared by queued and direct exports: the job and the direct read both
 * skip the admin's record policies, so a policy refuses the kinds that carry its rows.
 */
async function assertExportKindAccess(context: ApiContext, kind: ExportKind): Promise<void> {
  if (
    (kind === "customers" || kind === "orders" || kind === "top_customers") &&
    (await customerScope(context)).kind !== "allowAll"
  ) {
    throw new RpcError("FORBIDDEN")
  }
  if (kind === "orders" || kind === "order_lines" || kind === "top_customers") {
    await assertUnscopedOrders(context)
  }
  if (
    (kind === "products" || kind === "stock" || kind === "low_stock") &&
    (await adminScope(context, "products")).kind !== "allowAll"
  ) {
    throw new RpcError("FORBIDDEN")
  }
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
  .post("/visits", visits.guard, visits.input, async (c) => {
    const { platform, ctx } = c.var.rpc
    return c.json(await reportVisits(platform, ctx.channel.id, c.req.valid("json")), 200)
  })
  .post("/live", live.guard, live.input, async (c) => {
    const { platform, ctx } = c.var.rpc
    return c.json(await liveVisits(platform, ctx.channel.id, ctx.now), 200)
  })
  .route("/", breakdownRoutes)
  .post("/profit", profit.guard, profit.input, async (c) => {
    const context = c.var.rpc
    const scoped = await orderCondition(context)
    return c.json(
      await reportProfit(context.platform, context.ctx.channel.id, c.req.valid("json"), scoped),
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
    await assertExportKindAccess(context, input.kind)
    await startReportExport(
      {
        platform: context.platform,
        channelId: context.ctx.channel.id,
        now: context.now,
        actor: context.ctx.actor,
        requestId: context.ctx.requestId,
        hasEmailProvider: Boolean(await currentSender(context.platform, context.notify)),
        permissions: context.ctx.actor.permissions,
      },
      input,
    )
    return c.json({ queued: true as const }, 200)
  })
  .get("/export/download", requirePermission("reports:read"), async (c) => {
    const context = c.var.rpc
    const kind = c.req.query("kind")
    if (!isExportKind(kind)) throw new RpcError("INVALID_INPUT", { message: "unknown export kind" })
    await assertExportKindAccess(context, kind)
    const maxRows = context.reportExportMaxRows ?? REPORT_EXPORT_DOWNLOAD_MAX_ROWS
    const result = await downloadReportCsv(
      {
        platform: context.platform,
        channelId: context.ctx.channel.id,
        now: context.now,
        actor: context.ctx.actor,
        requestId: context.ctx.requestId,
        permissions: context.ctx.actor.permissions,
      },
      { kind, from: c.req.query("from"), to: c.req.query("to") },
      maxRows,
    )
    if (result.status === "too_large") {
      throw new ReportExportError(
        "EXPORT_TOO_LARGE",
        `export has more than ${maxRows} rows; use the queued export`,
      )
    }
    return c.body(result.csv, 200, {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${result.filename}"`,
      "cache-control": "no-store",
    })
  })
