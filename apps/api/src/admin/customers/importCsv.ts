import { contract, RpcError } from "@openmers/contract"
import { CUSTOMER_IMPORT_MAX_ROWS, importCustomers, parseCustomerCsv } from "@openmers/core"
import { Hono } from "hono"
import { fromContract } from "../../rpc/adminRoute"
import type { RpcEnv } from "../../rpc/context"
import { customerCondition, customerScope } from "./access"

const importCsv = fromContract(contract.admin.customers.importCsv)

/** Customer CSV import (`/rpc/admin/customers/importCsv`): a bad row keeps its line, the rest go in. */
export const importRoutes = new Hono<RpcEnv>().post(
  "/importCsv",
  importCsv.guard,
  importCsv.input,
  async (c) => {
    const { csv, dryRun = false } = c.req.valid("json")
    const { ctx } = c.var.rpc
    const parsed = parseCustomerCsv(csv)
    if (parsed.dataRows > CUSTOMER_IMPORT_MAX_ROWS) {
      throw new RpcError("BAD_REQUEST", {
        message: `CSV has ${parsed.dataRows} data rows; the limit is ${CUSTOMER_IMPORT_MAX_ROWS}`,
      })
    }
    const results = await importCustomers(ctx, {
      channelId: ctx.channel.id,
      entries: parsed.entries,
      dryRun,
      scope: customerCondition(await customerScope(c.var.rpc)),
    })
    const rows = [
      ...parsed.errors.map((error) => ({ ...error, ok: false as const, code: "INVALID_INPUT" })),
      ...results,
    ].sort((a, b) => a.line - b.line)
    const counts = { created: 0, updated: 0, unchanged: 0, failed: 0 }
    for (const row of rows) counts[row.ok ? row.status : "failed"] += 1
    return c.json({ dryRun, total: parsed.dataRows, counts, rows }, 200)
  },
)
