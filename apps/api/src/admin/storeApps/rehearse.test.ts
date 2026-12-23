import { readdirSync } from "node:fs"
import { basename, dirname } from "node:path"
import { createDraft, loadDraftCode } from "@openmers/core"
import { afterAll, afterEach, expect, it } from "vitest"
import { nodeCopies } from "../../platform/node/copies"
import { backgroundAdminContext } from "../../rpc/background"
import { commerceHarness, type Json, NOW, signedIn } from "../../shop/checkout/testHarness"
import { testCodeRunner } from "./__testing__/codeRunner"
import { type RehearsalStep, rehearse } from "./rehearse"

const codeRunner = testCodeRunner()
afterAll(() => codeRunner.close())
const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

const FILES = {
  "app.json": JSON.stringify({
    name: "Cancel gift",
    permissions: ["orders:read", "orders:write"],
    records: ["seen"],
    functions: {
      note: { file: "note.js" },
      onCancel: { file: "onCancel.js" },
    },
    events: [{ on: "order.cancelled", run: "onCancel" }],
    buyers: { mail: true, credit: { dailyMax: 500 } },
  }),
  "note.js": `export default ({ order }, { store }) => store("orders.notes.add", { orderId: order, body: "packed" })`,
  "onCancel.js": `export default async ({ data }, { store }) => {
    const { order } = await store("orders.get", { id: data.order })
    await store("records.put", { type: "seen", key: data.order, data: {} })
    await store("credit.give", { key: data.order, customer: order.buyer.customerId, amount: 500, reason: "Sorry" })
    await store("mail.send", { key: data.order, order: data.order, subject: "Sorry", text: "A gift" })
    return order.state
  }`,
}

async function setup() {
  const h = await commerceHarness(closers)
  const platform = Object.assign(h.platform, { codeRunner, copies: nodeCopies(h.sqlite.write) })
  const jane = await signedIn(h, "jane@example.com")
  await jane.call("shop/cart/addLine", { variant: h.variant, quantity: 1 })
  const headers = { "idempotency-key": "rehearse-1" }
  const placed = await jane.call("shop/checkout/reserve", { paymentMethod: "cod" }, headers)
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
  const ctx = { platform, now: NOW, actor: { type: "admin" as const, id: adminId } }
  const { publicId } = await createDraft(ctx, { key: "gift", files: FILES })
  const context = await backgroundAdminContext(platform, {
    adminUserId: adminId,
    channelId: h.one<number>("SELECT id FROM channels"),
    now: NOW,
    commerce: h.commerce,
  })
  if (!context) throw new Error("no admin")
  const app = await loadDraftCode(platform, publicId)
  const attempt = (steps: RehearsalStep[], who = context) => rehearse(who, app, steps)
  return { h, order: placed.json.order.id as string, context, attempt }
}

it("changes orders on a copy, brings the events to the draft and leaves the shop as it was", async () => {
  const { h, order, attempt } = await setup()
  const everything = () =>
    ["orders", "stock_levels", "order_notes", "store_app_records", "store_credit_entries"]
      .concat(["audit_log", "outbox", "payments"])
      .map((table) => JSON.stringify(h.sqlite.write.prepare(`SELECT * FROM ${table}`).all()))
  const before = everything()
  const seen: Json = await attempt([
    { run: "note", input: { order } },
    { call: "orders.cancel", input: { id: order } },
    { call: "orders.get", input: { id: order } },
    { call: "nothing.here" },
  ])
  expect(seen.steps.map(({ step, ok }: Json) => [step, ok])).toEqual([
    ["note", true],
    ["orders.cancel", true],
    ["order.cancelled → onCancel", true],
    ["orders.get", true],
    ["nothing.here", false],
  ])
  expect(seen.steps[2].output).toBe("cancelled")
  expect(seen.changes).toContainEqual(
    expect.objectContaining({ action: "customers:credit.adjust", after: expect.any(String) }),
  )
  expect(seen.started).toEqual(
    expect.arrayContaining([
      { what: "order.cancelled", times: 1 },
      { what: "app_message, email", times: 1 },
    ]),
  )
  expect(everything()).toEqual(before)
  const file = h.sqlite.write.name
  expect(
    readdirSync(dirname(file)).filter((name) => name.startsWith(`.${basename(file)}`)),
  ).toEqual([])
})

it("starts a copy without keys, runs one at a time and keeps to the rights of who asks", async () => {
  const { h, order, context, attempt } = await setup()
  h.run(
    `INSERT INTO service_keys (name, hosts, ending, created_at, updated_at)
     VALUES ('X', '[]', '1234', 0, 0)`,
  )
  const copies = nodeCopies(h.sqlite.write)
  const copy = await copies.open()
  await expect(copies.open()).rejects.toThrow("another trial is running")
  const [keys] = await copy.batch([{ sql: "SELECT count(*) AS n FROM service_keys", params: [] }])
  expect(keys).toEqual([{ n: 0 }])
  await copy.close()
  await (await copies.open()).close()

  const limited = { ...context.admin, permissions: new Set(["apps:write", "orders:read"]) }
  const assignments = [{ channelId: null, roleCode: "dev", permissions: [...limited.permissions] }]
  const who = { ...context, admin: { ...limited, assignments } } as typeof context
  const { steps, changes }: Json = await attempt(
    [{ call: "orders.cancel", input: { id: order } }],
    who,
  )
  expect(steps[0]).toMatchObject({ ok: false })
  expect(changes).toEqual([])
})
