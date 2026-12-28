import { applyDraft, createDraft, editDraft, setStoreAppEnabled } from "@openmers/core"
import { afterAll, afterEach, describe, expect, it, vi } from "vitest"
import { testCodeRunner } from "../../admin/storeApps/__testing__/codeRunner"
import { commerceHarness, NOW } from "./testHarness"

const codeRunner = testCodeRunner()
afterAll(() => codeRunner.close())
const closers: (() => void)[] = []
afterEach(() => {
  vi.restoreAllMocks()
  for (const close of closers.splice(0)) close()
})

const FIELD = {
  key: "idNo",
  label: { en: "ID number", tr: "TC kimlik no" },
  required: true,
  place: "address",
}

/** A cart ready to order, in a shop with one app whose checkout rule has this body. */
async function setup(rule: string, options: { passOnFailure?: boolean } = {}) {
  const h = await commerceHarness(closers)
  Object.assign(h.platform, { codeRunner })
  const adminId = h.run(
    `INSERT INTO admin_users (public_id, email, name, status, created_at, updated_at)
     VALUES ('adm_app', 'app@example.com', 'App', 'active', ?, ?)`,
    NOW,
    NOW,
  )
  h.run(
    `INSERT INTO admin_role_assignments (admin_user_id, role_id, channel_id, created_at)
     SELECT ?, id, NULL, ? FROM roles WHERE code = 'super_admin'`,
    adminId,
    NOW,
  )
  const ctx = {
    platform: h.platform,
    now: NOW,
    actor: { type: "admin" as const, id: adminId },
  }
  const { publicId } = await createDraft(ctx, { key: "invoice" })
  const { revision } = await editDraft(ctx, {
    publicId,
    files: {
      "app.json": JSON.stringify({
        name: "Invoice",
        permissions: ["products:write"],
        records: ["seen"],
        functions: { check: { file: "check.js" } },
        checkout: { fields: [FIELD], rule: "check" },
      }),
      "check.js": `export default async (order, { store }) => { ${rule} }`,
    },
  })
  await applyDraft(ctx, { publicId, revision, ...options })
  const c = h.client()
  await c.call("shop/cart/addLine", { variant: h.variant, quantity: 1 })
  let n = 0
  const place = (idNo?: string) => {
    n += 1
    return c.call(
      "shop/checkout/reserve",
      {
        paymentMethod: "cod",
        email: "guest@example.com",
        ...(idNo ? { appFields: { "invoice.idNo": idNo } } : {}),
      },
      { "idempotency-key": `rule-key-${n}` },
    )
  }
  const orders = () => h.one<number>("SELECT count(*) FROM orders")
  const pause = () => setStoreAppEnabled(ctx, { key: "invoice", enabled: false })
  return { h, c, place, orders, pause }
}

describe("checkout rules of the shop's own apps", () => {
  it("asks for the fields, refuses at one of them and keeps them on the order", async () => {
    const t = await setup(`
      await store("records.put", { type: "seen", key: order.cart, data: order })
      return order.fields.idNo === "11111111110" ? null : { message: "Not valid", field: "idNo" }`)
    const { json } = await t.c.call("shop/checkout/fields")
    expect(json.items).toMatchObject([
      { id: "invoice.idNo", label: "ID number", required: true, place: "address" },
    ])

    expect((await t.place()).json.data).toEqual({
      refused: { field: "invoice.idNo", message: null },
    })
    expect((await t.place("123")).json.data).toEqual({
      refused: { field: "invoice.idNo", message: "Not valid" },
    })
    expect(t.orders()).toBe(0)
    expect(t.h.one("SELECT count(*) FROM checkout_reservations")).toBe(0)

    expect((await t.place("11111111110")).status).toBe(200)
    expect(JSON.parse(t.h.one("SELECT custom_fields FROM orders"))).toEqual({
      checkout: [{ app: "invoice", key: "idNo", label: "ID number", value: "11111111110" }],
    })
    const seen = JSON.parse(t.h.one("SELECT data FROM store_app_records"))
    expect(seen).toMatchObject({
      total: 1000,
      paymentMethod: "cod",
      email: "guest@example.com",
      lines: [{ sku: "PEN-1", quantity: 1 }],
    })
    expect(seen.holdUntil).toBeGreaterThan(NOW)
  })

  it.each([
    ["hangs", "await new Promise(() => {})"],
    ["throws", "throw new Error('broken')"],
    ["answers nonsense", "return { ok: false }"],
    ["changes the shop", `await store("products.setStatus", {}); return null`],
  ])("stops the order when the rule %s", async (_name, rule) => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {})
    const t = await setup(rule)
    const started = Date.now()
    expect((await t.place("1")).json.code).toBe("CONFLICT")
    expect(Date.now() - started).toBeLessThan(4000)
    expect(t.orders()).toBe(0)
    expect(log).toHaveBeenCalledWith(expect.stringContaining("invoice gave no answer"))
    // the way out for a shop whose rule broke
    await t.pause()
    expect((await t.place()).status).toBe(200)
  })

  it("lets orders through a broken rule only when that was chosen, never past a refusal", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    const broken = await setup("throw new Error('broken')", { passOnFailure: true })
    expect((await broken.place("1")).status).toBe(200)
    const strict = await setup(`return { message: "No" }`, { passOnFailure: true })
    expect((await strict.place("1")).json.data.refused.message).toBe("No")
  })
})
