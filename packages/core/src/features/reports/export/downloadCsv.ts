import { channels } from "@openmers/db"
import { eq } from "drizzle-orm"
import type { CtxActor } from "../../../ctx"
import type { Platform } from "../../../platform"
import { auditStatement } from "../../audit"
import { reportAuditActor } from "../admin/auditActor"
import { validateRange } from "../admin/range"
import { dayBounds } from "../time/dayBounds"
import { loaderFor } from "./loaders"
import { collectCsv } from "./readers"
import {
  EXPORT_EXTRA_PERMISSION,
  EXPORT_PERMISSION,
  type ExportKind,
  RANGE_KINDS,
  ReportExportError,
} from "./types"

/** Row cap for a direct browser download; larger exports fall back to the queued job. */
export const REPORT_EXPORT_DOWNLOAD_MAX_ROWS = 5000

export type ReportCsvDownloadCtx = {
  platform: Platform
  channelId: number
  now: number
  actor: CtxActor
  requestId: string
  permissions: ReadonlySet<string>
}

export type ReportCsvDownloadInput = { kind: ExportKind; from?: string; to?: string }

export type ReportCsvDownloadResult =
  | { status: "ok"; filename: string; csv: string; rows: number }
  | { status: "too_large" }

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/

function assertDownloadPermission(kind: ExportKind, permissions: ReadonlySet<string>): void {
  const permission = EXPORT_PERMISSION[kind]
  if (!permissions.has(permission)) {
    throw new ReportExportError("EXPORT_FORBIDDEN", `missing permission ${permission}`)
  }
  const extra = EXPORT_EXTRA_PERMISSION[kind]
  if (extra && !permissions.has(extra)) {
    throw new ReportExportError("EXPORT_FORBIDDEN", `missing permission ${extra}`)
  }
}

/** Same day-range rules as the queued export; returns the validated range for range kinds. */
function downloadRange(input: ReportCsvDownloadInput): { from: string; to: string } | null {
  if (!RANGE_KINDS.has(input.kind)) return null
  if (
    typeof input.from !== "string" ||
    typeof input.to !== "string" ||
    !DAY_RE.test(input.from) ||
    !DAY_RE.test(input.to)
  ) {
    throw new ReportExportError("EXPORT_BAD_REQUEST", "from and to are required for this export")
  }
  return validateRange({ from: input.from, to: input.to })
}

/**
 * Produces the CSV for one export kind synchronously, capped at `maxRows`. Over the cap reports
 * `too_large` instead of truncating, so the caller can fall back to the queued export.
 */
export async function downloadReportCsv(
  ctx: ReportCsvDownloadCtx,
  input: ReportCsvDownloadInput,
  maxRows = REPORT_EXPORT_DOWNLOAD_MAX_ROWS,
): Promise<ReportCsvDownloadResult> {
  assertDownloadPermission(input.kind, ctx.permissions)
  const actor = reportAuditActor(ctx.actor)
  if (actor.type !== "admin" || actor.id === undefined) {
    throw new ReportExportError("EXPORT_FORBIDDEN", "export must be requested by an admin")
  }

  const [channel] = await ctx.platform.db
    .select({ timezone: channels.timezone })
    .from(channels)
    .where(eq(channels.id, ctx.channelId))
    .limit(1)
  if (!channel) {
    throw new ReportExportError("EXPORT_BAD_REQUEST", "unknown channel")
  }

  const range = downloadRange(input)
  const bounds = range
    ? {
        start: dayBounds(range.from, channel.timezone)[0],
        end: dayBounds(range.to, channel.timezone)[1],
      }
    : null
  const result = await collectCsv(
    loaderFor(ctx.platform, input.kind, ctx.channelId, bounds),
    input.kind,
    maxRows,
  )
  if (result.truncated) return { status: "too_large" }

  const audit = auditStatement(
    ctx.platform.db,
    {
      actor,
      action: "reports:export",
      entityType: "report_export",
      entityPublicId: `report:${ctx.channelId}:${input.kind}`,
      channelId: ctx.channelId,
      requestId: ctx.requestId,
      after: { kind: input.kind, from: range?.from ?? null, to: range?.to ?? null },
    },
    ctx.now,
  )
  await ctx.platform.atomic([audit])

  const day = new Date(ctx.now).toISOString().slice(0, 10)
  return {
    status: "ok",
    filename: `${input.kind}-${day}.csv`,
    csv: result.lines.join("\n"),
    rows: result.rows,
  }
}
