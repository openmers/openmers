import { afterEach, expect, it } from "vitest"
import { admin, commerceHarness } from "../checkout/testHarness"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

it("closes the shop, and lets in who knows the password until it changes", async () => {
  const h = await commerceHarness(closers)
  const a = await admin(h)
  const c = h.client()
  const set = async (patch: object) => (await a.call("admin/store/lock/update", patch)).json
  const open = async (password: string) =>
    (await c.call("shop/lock/open", { password })).json.pass as string | null
  const passes = async (pass: string) => (await c.call("shop/lock/check", { pass })).json.ok

  expect(await set({ closed: true, message: "Soon" })).toEqual({
    closed: true,
    message: "Soon",
    hasPassword: false,
  })
  // no password lets nobody in
  expect(await open("anything")).toBeNull()

  expect(await set({ password: "first-guests" })).toMatchObject({ closed: true, hasPassword: true })
  expect(h.one<string>("SELECT value FROM settings WHERE key = 'storefront.lock'")).not.toContain(
    "first-guests",
  )
  expect(await open("wrong")).toBeNull()
  const pass = (await open("first-guests")) ?? ""
  expect(await passes(pass)).toBe(true)
  expect(await passes("made-up")).toBe(false)

  await set({ password: "other-guests" })
  expect(await passes(pass)).toBe(false)
  expect((await a.call("admin/store/lock/update", { password: "abc" })).status).toBe(400)
  expect(await set({ closed: false, password: "" })).toMatchObject({ hasPassword: false })
})
