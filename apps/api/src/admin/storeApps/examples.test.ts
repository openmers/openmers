import { execFileSync } from "node:child_process"
import { readdirSync, readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import {
  applyDraft,
  createDraft,
  enqueueStatement,
  getBalance,
  loadLiveCode,
  parseManifest,
  runOutboxOnce,
} from "@openmers/core"
import { afterAll, afterEach, describe, expect, it } from "vitest"
import { rpcAdminRoutes } from "../../rpc"
import { backgroundAdminContext } from "../../rpc/background"
import { commerceHarness, type Json, signedIn } from "../../shop/checkout/testHarness"
import { testCodeRunner } from "./__testing__/codeRunner"
import { draftProblems, uiProblems } from "./compile"
import examples from "./examples.json" with { type: "json" }
import { storeAppHandlers } from "./jobs"
import { runFunction } from "./runFunction"

const codeRunner = testCodeRunner()
afterAll(() => codeRunner.close())
const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

/** A shop with one of the examples live, on today's clock: the examples ask the real one. */
async function live(key: keyof typeof examples) {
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

it("hands out the examples as they are in the admin, and they hold every rule", () => {
  const script = fileURLToPath(new URL("../../../../../scripts/pack-examples.mjs", import.meta.url))
  const file = new URL("./examples.json", import.meta.url)
  const before = readFileSync(file, "utf8")
  execFileSync("node", [script])
  expect(readFileSync(file, "utf8")).toBe(before)
  // the app that the docs build step by step
  const lesson = new URL(
    "../../../../../integration-tests/docs-media/packing-list/",
    import.meta.url,
  )
  const taught = Object.fromEntries(
    readdirSync(lesson).map((name) => [name, readFileSync(new URL(name, lesson), "utf8")]),
  )
  for (const files of [...Object.values(examples), { "app.json": "", ...taught }]) {
    const manifest = parseManifest(files["app.json"], Object.keys(files))
    expect(draftProblems({ files, manifest, problem: null }, rpcAdminRoutes)).toEqual([])
    expect(uiProblems(files)).toEqual([])
  }
})

describe("team tasks", () => {
  it("keeps who added and who finished a task", async () => {
    const h = await live("team-tasks")
    await expect(h.admin("add", "  ")).rejects.toThrow("1 to 200")
    await h.admin("add", " Call the courier ")
    const [task] = (await h.admin("list")) as unknown as { key: string }[]
    expect(task).toMatchObject({ text: "Call the courier", addedBy: "App", doneBy: null })
    await h.admin("finish", { key: task?.key, done: true })
    expect(await h.admin("list")).toMatchObject([{ doneBy: "App" }])
    await h.admin("remove", task?.key)
    expect(await h.admin("list")).toEqual([])
    await expect(h.admin("finish", { key: task?.key, done: true })).rejects.toThrow("deleted")
  })
})

describe("appointments", () => {
  const always = Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((day) => [day, ["09:00", "17:00"]]))

  it("holds a time for one buyer, confirms it with the order and frees it on cancel", async () => {
    const h = await live("appointments")
    const product = h.one<string>("SELECT public_id FROM products")
    const [jane, eve] = [
      await signedIn(h, "jane@example.com"),
      await signedIn(h, "eve@example.com"),
    ]
    expect((await h.visitor(jane)("free", { product })).output).toBeNull()
    await h.admin("save", { product, minutes: 60, hours: always })
    const { starts } = (await h.visitor(jane)("free", { product })).output as { starts: string[] }
    expect(starts.length).toBeGreaterThan(100)
    const [first, second] = [starts[20], starts[21]]

    const tries = await Promise.all(
      [jane, eve].map((who) => h.visitor(who)("hold", { product, start: first })),
    )
    expect(tries.filter(({ output }) => output.taken)).toHaveLength(1)
    const held = tries.find(({ output }) => output.value)?.output.value as string
    // changing one's mind gives the first time back
    const moved = await h.visitor(jane)("hold", { product, start: second, before: held })
    const value = moved.output.value as string
    const free = async () =>
      ((await h.visitor(eve)("free", { product })).output as { starts: string[] }).starts
    expect(await free()).toContain(first)
    expect(await free()).not.toContain(second)

    const buy = async (who: typeof jane, slot: string | undefined, id: string) => {
      const appFields = slot ? { "appointments.slot": slot } : {}
      const body = { paymentMethod: "cod", appFields }
      return who.call("shop/checkout/reserve", body, { "idempotency-key": id })
    }
    await jane.call("shop/cart/addLine", { variant: h.variant, quantity: 1 })
    expect((await buy(jane, undefined, "buy-none")).json.data.refused.message).toContain(
      "pick a time",
    )
    expect((await buy(jane, `${second} #AAAAAA`, "buy-wrong")).json.data.refused.message).toContain(
      "no longer held",
    )
    const placed = await buy(jane, value, "buy-right")
    const order = placed.json.order.id as string
    await h.work()
    expect(await h.admin("bookings")).toEqual([
      expect.objectContaining({ start: second, order, clash: false, service: "Pen" }),
    ])
    const seen = (await jane.call("shop/orders/get", { id: order })).json.order
    expect(seen.info).toEqual([{ label: "Appointment", value: second }])
    // the code of a sold time does not buy it twice
    await eve.call("shop/cart/addLine", { variant: h.variant, quantity: 1 })
    expect((await buy(eve, value, "buy-again")).json.data.refused.message).toContain(
      "no longer held",
    )

    await h.event("order.cancelled", order)
    expect(await h.admin("bookings")).toEqual([])
    expect(await free()).toContain(second)
  })
})

describe("loyalty points", () => {
  it("counts a completed order once, follows refunds and pays out only what is there", async () => {
    const h = await live("loyalty-points")
    const jane = await signedIn(h, "jane@example.com")
    const mine = h.visitor(jane)
    expect((await h.visitor(h.client())("mine")).output).toBeNull()
    await h.admin("save", { spend: 10, points: 60, credit: 500 })
    await jane.call("shop/cart/addLine", { variant: h.variant, quantity: 1 })
    const headers = { "idempotency-key": "points-1" }
    const placed = await jane.call("shop/checkout/reserve", { paymentMethod: "cod" }, headers)
    const order = placed.json.order.id as string
    await h.event("order.completed", order)
    expect((await mine("mine")).output.points).toBe(0)
    h.run("UPDATE orders SET state = 'completed'")
    await h.event("order.completed", order)
    await h.event("order.completed", order)
    expect((await mine("mine")).output).toMatchObject({ points: 100, step: 60, currency: "USD" })

    const both = await Promise.all([mine("redeem"), mine("redeem")])
    expect(both.filter(({ ok }) => ok)).toHaveLength(1)
    const customer = h.one<number>("SELECT id FROM customers")
    expect(await getBalance(h.platform, customer, "USD")).toBe(500)
    expect((await mine("mine")).output.points).toBe(40)
    expect(await mine("redeem")).toMatchObject({ ok: false })

    h.run("UPDATE payments SET refunded_amount = amount")
    h.run(
      `INSERT INTO payments (public_id, order_id, payment_method_id, amount, currency, state,
         refunded_amount, created_at, updated_at)
       SELECT 'pay_0000000001', o.id, 1, 400, 'USD', 'settled', 400, 0, 0 FROM orders o
       WHERE NOT EXISTS (SELECT 1 FROM payments)`,
    )
    await h.event("refund.settled", order)
    expect((await mine("mine")).output.points).toBe(0)
    const [card] = (await h.admin("cards")) as unknown as { points: number }[]
    expect(card?.points).toBeLessThanOrEqual(0)
  })
})
