import {
  type AdminActor,
  type CodeResult,
  type Platform,
  resolvePermissions,
  type StoreAppCode,
  StoreAppError,
} from "@openmers/core"
import { rpcAdminRoutes, rpcInvoker } from "../../rpc"
import type { ApiContext } from "../../rpc/base"
import { shopGate } from "./shopGate"

/** The person behind the app, cut down to what the manifest asks for, in every channel they work in. */
function limited(admin: AdminActor, permissions: readonly string[], channelId: number): AdminActor {
  const assignments = admin.assignments.map((assignment) => ({
    channelId: assignment.channelId,
    // not the original code: a super admin's role would bring every permission back
    roleCode: "app",
    permissions: [...resolvePermissions([assignment], assignment.channelId ?? channelId)].filter(
      (permission) => permissions.includes(permission),
    ),
  }))
  const held = [...admin.permissions].filter((permission) => permissions.includes(permission))
  return { ...admin, assignments, permissions: new Set(held) }
}

/**
 * Runs one function of an app. `context.admin` is who stands behind it: the person trying a draft, or
 * the one who applied the live version (`backgroundAdminContext`), so an app never outgrows them.
 */
export async function runFunction(
  context: ApiContext,
  app: StoreAppCode,
  call: {
    name: string
    input: unknown
    timeoutMs?: number
    unattended?: boolean
    readOnly?: boolean
    /** The signed-in customer a visitor's run is for. */
    customer?: { id: string } | null
    /** `context` is a copy of the shop that may be changed; `services` still knows the saved keys. */
    trial?: { services: Platform }
  },
): Promise<CodeResult> {
  const { codeRunner } = context.platform
  if (!codeRunner) throw new StoreAppError("OFF", "this server is not set up to run apps")
  if (!context.admin) throw new Error("an app runs on behalf of an admin")
  const fn = Object.hasOwn(app.manifest.functions, call.name)
    ? app.manifest.functions[call.name]
    : undefined
  if (!fn) throw new StoreAppError("NOT_FOUND", `the app has no function ${call.name}`)
  const modules = Object.entries(app.files).filter(([name]) => name.endsWith(".js"))
  return codeRunner.run({
    app: `${app.key}:${app.draftId}`,
    modules: Object.fromEntries(modules),
    entry: fn.file,
    input: call.input,
    timeoutMs: call.timeoutMs,
    store: shopGate({
      scope: {
        platform: context.platform,
        now: context.now,
        appId: app.appId,
        draftId: app.draftId,
      },
      app,
      platform: call.trial?.services ?? context.platform,
      trial: call.trial !== undefined,
      shop: { platform: context.platform, now: context.now, channel: context.ctx.channel },
      readOnly: call.readOnly === true || (app.draftId !== 0 && !call.trial),
      person: call.unattended ? null : { id: context.admin.publicId, name: context.admin.name },
      customer: call.customer ?? null,
      routes: rpcAdminRoutes,
      invoke: rpcInvoker({
        ...context,
        // names the app in the audit log beside the admin
        requestId: `app-${app.key}-${context.requestId}`,
        internalAdmin: limited(context.admin, app.manifest.permissions, context.ctx.channel.id),
      }),
    }),
  })
}
