import {
  MANIFEST_FILE,
  noteFailedRun,
  noteGoodRun,
  parseManifest,
  type StoreAppCode,
  StoreAppError,
  withdrawnReason,
} from "@openmers/core"
import { rpcAdminRoutes } from "../../rpc"
import type { ApiContext } from "../../rpc/base"
import { draftProblems } from "./compile"
import { runFunction } from "./runFunction"
import { serviceProblems } from "./services"

/** What this version of the shop finds wrong with an app's files, without running them. */
export function codeProblems(files: Record<string, string>): string[] {
  try {
    const manifest = parseManifest(files[MANIFEST_FILE] ?? "", Object.keys(files))
    return draftProblems({ files, manifest, problem: null }, rpcAdminRoutes)
  } catch (error) {
    if (error instanceof StoreAppError) return [error.message]
    throw error
  }
}

/**
 * Checks a live app: an update of the shop may have taken a call away, a key may be gone, and its own health
 * function knows best what it needs from others.
 */
export async function checkApp(context: ApiContext, app: StoreAppCode): Promise<string[]> {
  const { platform, now } = context
  const problems = [...codeProblems(app.files), ...(await serviceProblems(platform, app.manifest))]
  const gone = await withdrawnReason(platform, app.key, fetch)
  if (gone) problems.push(gone)
  const { health } = app.manifest
  if (problems.length === 0 && health) {
    const result = await runFunction(context, app, {
      name: health,
      input: null,
      unattended: true,
      readOnly: true,
    })
    if (!result.ok) problems.push(`${health}: ${result.message}`)
  }
  if (problems.length > 0) {
    const channelId = context.ctx.channel.id
    await noteFailedRun(platform, { key: app.key, error: problems.join("; "), channelId }, now)
  } else if (health) await noteGoodRun(platform, { key: app.key, kind: "check" }, now)
  return problems
}
