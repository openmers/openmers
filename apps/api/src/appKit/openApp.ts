import {
  applyDraft,
  createDraft,
  enqueueStatement,
  loadLiveCode,
  type Outside,
  runOutboxOnce,
} from "@openmers/core"
import type { testCodeRunner } from "../admin/storeApps/__testing__/codeRunner"
import { storeAppHandlers } from "../admin/storeApps/jobs"
import { runFunction } from "../admin/storeApps/runFunction"
import { rpcInvoker } from "../rpc"
import { backgroundAdminContext } from "../rpc/background"
import { commerceHarness, type Json } from "../shop/checkout/testHarness"

type CodeRunner = ReturnType<typeof testCodeRunner>

/** A shop on today's clock, as apps ask the real one, with one app live and its events answered. */
export async function openApp(
  app: { key: string; files: Readonly<Record<string, string>> },
  codeRunner: CodeRunner,
  closers: (() => void)[],
  outside?: Outside,
) {
  const h = await commerceHarness(closers)
  const now = Date.now()
  h.clock.now = now
  const platform = Object.assign(h.platform, { codeRunner, outside })
  const adminId = h.run(
    `INSERT INTO admin_users (public_id, email, name, status, created_at, updated_at)
     VALUES ('adm_app', 'app@example.com', 'App', 'active', 0, 0)`,
  )
  const roleId = h.run(
    `INSERT INTO roles (public_id, code, name, is_system, created_at, updated_at)
     VALUES ('rol_app', 'SuperAdmin', 'SuperAdmin', 1, 0, 0)`,
  )
  h.run(
    `INSERT INTO admin_role_assignments (admin_user_id, role_id, channel_id, created_at)
     VALUES (?, ?, NULL, 0)`,
    adminId,
    roleId,
  )
  const ctx = { platform, now, actor: { type: "admin" as const, id: adminId } }
  const { publicId } = await createDraft(ctx, app)
  await applyDraft(ctx, { publicId, revision: 0 })
  const channelId = h.one<number>("SELECT id FROM channels")

  const asAdmin = async () => {
    const who = { adminUserId: adminId, channelId, now, commerce: h.commerce }
    const context = await backgroundAdminContext(platform, who)
    if (!context) throw new Error("no admin")
    return context
  }
  const execute = async (name: string, input: unknown, unattended: boolean) => {
    const code = await loadLiveCode(platform, app.key)
    const result = await runFunction(await asAdmin(), code, { name, input, unattended })
    if (!result.ok) throw new Error(result.message)
    return result.output as Json
  }
  /** As the admin's page calls it. */
  const admin = (name: string, input: unknown = null) => execute(name, input, false)
  /** A call of the Admin API, e.g. `orders.get`. */
  const call = async (path: string, input: unknown = {}) =>
    (await rpcInvoker(await asAdmin())(["admin", ...path.split(".")], input)) as Json

  /** Lets the app answer the events that wait. */
  const work = async () => {
    const handlers = storeAppHandlers(h.commerce)
    for (let turn = 0; turn < 2; turn += 1) await runOutboxOnce(platform, handlers, { now })
    const failed = h.one<string>(
      "SELECT last_error FROM outbox WHERE event = 'storeApp.run' AND status = 'failed'",
    )
    if (failed) throw new Error(failed)
  }
  const event = async (name: string, data: Record<string, string>) => {
    const job = { kind: "event" as const, event: name, payload: data }
    await platform.atomic([enqueueStatement(platform.db, job, now)])
    await work()
  }
  const visitor =
    (client: Pick<ReturnType<typeof h.client>, "call">) =>
    async (name: string, input: unknown = null) =>
      (await client.call("shop/apps/run", { app: app.key, run: name, input })).json as Json
  return { ...h, platform, channelId, execute, admin, call, event, work, visitor }
}
