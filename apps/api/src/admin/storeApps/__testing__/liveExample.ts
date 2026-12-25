import {
  applyDraft,
  createDraft,
  enqueueStatement,
  loadLiveCode,
  runOutboxOnce,
} from "@openmers/core"
import { expect } from "vitest"
import { backgroundAdminContext } from "../../../rpc/background"
import { commerceHarness, type Json } from "../../../shop/checkout/testHarness"
import examples from "../examples.json" with { type: "json" }
import { storeAppHandlers } from "../jobs"
import { runFunction } from "../runFunction"
import type { testCodeRunner } from "./codeRunner"

export type ExampleKey = keyof typeof examples

/** A shop with one of the examples live, on today's clock: the examples ask the real one. */
export async function liveExample(
  key: ExampleKey,
  codeRunner: ReturnType<typeof testCodeRunner>,
  closers: (() => void)[],
) {
  const h = await commerceHarness(closers)
  const now = Date.now()
  h.clock.now = now
  const platform = Object.assign(h.platform, { codeRunner })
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
  const { publicId } = await createDraft(ctx, { key, files: examples[key] })
  await applyDraft(ctx, { publicId, revision: 0 })
  const channelId = h.one<number>("SELECT id FROM channels")
  /** As the admin's page calls it. */
  const admin = async (name: string, input: unknown = null) => {
    const context = await backgroundAdminContext(platform, {
      adminUserId: adminId,
      channelId,
      now,
      commerce: h.commerce,
    })
    if (!context) throw new Error("no admin")
    const result = await runFunction(context, await loadLiveCode(platform, key), { name, input })
    if (!result.ok) throw new Error(result.message)
    return result.output as Json
  }
  const event = async (name: string, order: string) => {
    const job = { kind: "event" as const, event: name, payload: { order } }
    await platform.atomic([enqueueStatement(platform.db, job, now)])
    await work()
  }
  const work = async () => {
    const handlers = storeAppHandlers(h.commerce)
    for (let turn = 0; turn < 2; turn += 1) await runOutboxOnce(platform, handlers, { now })
    const failed =
      "SELECT last_error FROM outbox WHERE event = 'storeApp.run' AND status = 'failed'"
    expect(h.one(failed)).toBeUndefined()
  }
  const visitor =
    (client: { call: ReturnType<typeof h.client>["call"] }) =>
    async (run: string, input: unknown = null) =>
      (await client.call("shop/apps/run", { app: key, run, input })).json as Json
  return { ...h, platform, channelId, admin, event, work, visitor }
}
