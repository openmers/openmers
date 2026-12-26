import { RpcError } from "@openmers/contract"
import {
  isWorthNoting,
  loadLiveCode,
  noteGoodRun,
  StoreAppError,
  storefrontView,
} from "@openmers/core"
import { runFunction } from "../../admin/storeApps/runFunction"
import { backgroundAdminContext } from "../../rpc/background"
import type { RpcEnv } from "../../rpc/context"

export type VisitorContext = RpcEnv["Variables"]["rpc"]
export type LiveCode = Awaited<ReturnType<typeof loadLiveCode>>
export type VisitorAnswer = { ok: boolean; output: unknown; message: string | null }

const RUN_MS = 5000
const MAX_INPUT_CHARS = 20_000

export function checkInput(input: unknown): void {
  if (JSON.stringify(input ?? null).length > MAX_INPUT_CHARS) {
    throw new RpcError("INVALID_INPUT", { message: "too much input" })
  }
}

/**
 * Runs a function the app lists for visitors, with the rights of who applied the app, cut down to its manifest, like one
 * started by an event. Failures are not counted against the app: any visitor could cause them, and ten would stop it.
 */
export async function runForVisitor(
  { platform, ctx, commerce, customer }: VisitorContext,
  app: LiveCode,
  name: string,
  input: unknown,
): Promise<VisitorAnswer> {
  checkInput(input)
  const { key, appliedByAdminId } = app
  if (!app.manifest.storefront?.functions.includes(name)) {
    throw new StoreAppError("NOT_FOUND", `visitors cannot run ${name}`)
  }
  const behind =
    appliedByAdminId === null
      ? null
      : await backgroundAdminContext(platform, {
          adminUserId: appliedByAdminId,
          channelId: ctx.channel.id,
          now: ctx.now,
          commerce,
        })
  if (!behind) throw new StoreAppError("OFF", "this app is not available")
  const result = await runFunction(behind, app, {
    name,
    input,
    timeoutMs: RUN_MS,
    unattended: true,
    customer: customer ? { id: customer.publicId } : null,
  })
  if (!result.ok) {
    console.warn(`[storeApp.visitor] ${key}/${name}: ${result.message}`)
    // the app's own words are for the visitor; why the server could not run it is not
    const message = result.error === "FAILED" ? result.message : "the app did not answer"
    return { ok: false, output: null, message }
  }
  if (isWorthNoting(app, ctx.now)) await noteGoodRun(platform, { key, kind: "run" }, ctx.now)
  return { ok: true, output: result.output, message: null }
}

/** The live app and one of its views in the shop. */
export async function liveView(platform: VisitorContext["platform"], key: string, view: string) {
  const app = await loadLiveCode(platform, key)
  const shown = storefrontView(app.manifest, view)
  if (!shown) throw new StoreAppError("NOT_FOUND", "the app does not show this")
  return { app, shown }
}
