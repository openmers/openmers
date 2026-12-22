import { contract, productCreateInputSchema, RpcError } from "@openmers/contract"
import {
  type CreateProductInput,
  findUnknownTaxCategories,
  PRODUCT_IMPORT_MAX_ROWS,
  parseProductCsv,
  previewUpsertMany,
  upsertMany,
} from "@openmers/core"
import { Hono } from "hono"
import { fromContract } from "../../rpc/adminRoute"
import type { RpcEnv } from "../../rpc/context"
import { productCondition, productUpdateGate } from "./access"
import {
  figureTargets,
  hasFigures,
  importFigures,
  type RowFigures,
  rowFigures,
} from "./importFigures"

const importCsv = fromContract(contract.admin.products.importCsv)

type RowResult = {
  line: number
  ok: boolean
  status?: "created" | "updated" | "unchanged"
  publicId?: string | null
  version?: number | null
  sku?: string
  warning?: string
  code?: string
  message?: string
}

/** Boundary answer for a CSV that would exceed the batch limit before any work runs. */
function assertRowCount(total: number): void {
  if (total > PRODUCT_IMPORT_MAX_ROWS) {
    throw new RpcError("BAD_REQUEST", {
      message: `CSV has ${total} data rows; the limit is ${PRODUCT_IMPORT_MAX_ROWS}`,
    })
  }
}

/** Field-level message for one row; the contract schema remains the single validation source. */
function validationMessage(issues: readonly { path: PropertyKey[]; message: string }[]): string {
  return issues
    .slice(0, 5)
    .map((issue) => `${issue.path.map(String).join(".") || "(root)"}: ${issue.message}`)
    .join("; ")
    .slice(0, 500)
}

/**
 * Product CSV import (`/rpc/admin/products/importCsv`): parse at the boundary, validate each row with
 * the same schema as `products.create`, and run the rows through `upsertMany` (preview with
 * `dryRun`). Writes never take a second path; a bad row keeps its line and the rest still commit.
 */
export const importRoutes = new Hono<RpcEnv>().post(
  "/importCsv",
  importCsv.guard,
  importCsv.input,
  async (c) => {
    const { csv, dryRun = false } = c.req.valid("json")
    const parsed = parseProductCsv(csv, c.var.rpc.ctx.lang)
    assertRowCount(parsed.dataRows)

    const rows: RowResult[] = parsed.errors.map((error) => ({
      line: error.line,
      ok: false,
      code: "INVALID_INPUT",
      message: error.message,
    }))
    const inputs: CreateProductInput[] = []
    const figures: RowFigures[] = []
    const lines: number[] = []
    for (const entry of parsed.entries) {
      const check = productCreateInputSchema.safeParse(entry.input)
      const row = rowFigures(entry, c.var.rpc.ctx.channel.defaultCurrency)
      if (check.success && typeof row !== "string") {
        inputs.push(check.data)
        lines.push(entry.line)
        figures.push(row)
      } else {
        rows.push({
          line: entry.line,
          ok: false,
          code: "INVALID_INPUT",
          message: check.success ? String(row) : validationMessage(check.error.issues),
        })
      }
    }

    const targets = await figureTargets(c.var.rpc, figures)

    const unknownTaxCategories: { line: number; code: string }[] = []
    if (inputs.length > 0) {
      const mayUpdate = await productUpdateGate(c.var.rpc, contract.admin.products.importCsv)
      const scope = await productCondition(c.var.rpc)
      const results = dryRun
        ? await previewUpsertMany(c.var.rpc.ctx, inputs, mayUpdate, scope)
        : await upsertMany(c.var.rpc.ctx, inputs, mayUpdate, scope)
      const written = figures.filter((_, index) => results[index]?.ok)
      const failed = dryRun
        ? new Map<number, string>()
        : await importFigures(c.var.rpc, written, targets)
      if (dryRun) {
        const unknown = await findUnknownTaxCategories(c.var.rpc.ctx, inputs)
        for (const item of unknown) {
          unknownTaxCategories.push({ line: lines[item.index] ?? 1, code: item.code })
        }
      }
      const firstLines = new Map<string, number>()
      for (const result of results) {
        const line = lines[result.index] ?? 1
        const sku = inputs[result.index]?.variants[0]?.sku?.trim() ?? ""
        const first = firstLines.get(sku)
        if (first === undefined) firstLines.set(sku, line)
        const figureError = failed.get(line)
        if (figureError !== undefined) {
          rows.push({ line, ok: false, code: "INVALID_INPUT", message: figureError })
          continue
        }
        rows.push(
          result.ok
            ? {
                line,
                ok: true,
                // A price or stock cell is written every time, also when the product itself is the same.
                status:
                  result.status === "unchanged" && hasFigures(figures[result.index])
                    ? "updated"
                    : result.status,
                publicId: result.publicId,
                version: result.version,
                sku,
                ...(first === undefined ? {} : { warning: `same SKU as line ${first}` }),
              }
            : { line, ok: false, code: result.code, message: result.message },
        )
      }
    }

    rows.sort((a, b) => a.line - b.line)
    const counts = { created: 0, updated: 0, unchanged: 0, failed: 0 }
    for (const row of rows) {
      if (!row.ok) counts.failed++
      else if (row.status) counts[row.status]++
    }
    return c.json(
      {
        dryRun,
        total: parsed.dataRows,
        counts,
        rows,
        ...(dryRun ? { unknownTaxCategories } : {}),
      },
      200,
    )
  },
)
