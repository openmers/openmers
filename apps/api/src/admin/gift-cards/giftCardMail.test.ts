import { afterEach, expect, it } from "vitest"
import { admin, commerceHarness, NOW } from "../../shop/checkout/testHarness"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

const DAY = 86_400_000

it("mails a new card's code, and changes its note and last day until it is used", async () => {
  const h = await commerceHarness(closers)
  const a = await admin(h)
  await a.call("admin/giftCards/create", { amount: 1000 })
  expect(h.one<number>("SELECT count(*) FROM outbox WHERE kind = 'notify'")).toBe(0)

  const made = await a.call("admin/giftCards/create", {
    amount: 5000,
    expiresAt: NOW + 30 * DAY,
    sendTo: { email: "friend@example.com", message: "Enjoy" },
  })
  expect(made.status).toBe(200)
  const payload = JSON.parse(h.one<string>("SELECT payload FROM outbox WHERE kind = 'notify'"))
  expect(payload).toMatchObject({
    type: "gift_card",
    recipient: "friend@example.com",
    data: { amount: "$50.00", code: made.json.code, message: "Enjoy" },
  })
  // the code itself is nowhere else
  expect(h.one<string>("SELECT group_concat(after) FROM audit_log")).not.toContain(made.json.code)

  const id = made.json.giftCard.publicId
  const update = (patch: object) => a.call("admin/giftCards/update", { id, ...patch })
  expect((await update({ note: "Birthday" })).json.giftCard).toMatchObject({
    note: "Birthday",
    expiresAt: NOW + 30 * DAY,
  })
  expect((await update({ expiresAt: null })).json.giftCard).toMatchObject({
    note: "Birthday",
    expiresAt: null,
  })
  expect((await update({ expiresAt: NOW - DAY })).status).toBe(400)
  await a.call("admin/giftCards/void", { id })
  expect((await update({ note: "x" })).status).toBe(409)
  expect((await a.call("admin/giftCards/update", { id: "gft_none", note: "x" })).status).toBe(404)
})
