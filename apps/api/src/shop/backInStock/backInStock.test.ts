import { createEmailConfirmSigner, createNotifyHandlers, runOutboxOnce } from "@openmers/core"
import { afterEach, describe, expect, it } from "vitest"
import { routeGroup } from "../../middleware/rateLimit"
import {
  AUTH_SECRET,
  admin,
  commerceHarness,
  type Harness,
  NOW,
  signedIn,
} from "../checkout/testHarness"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

const soldOut = (h: Harness) =>
  h.run(
    "UPDATE stock_levels SET on_hand = 0, reserved = 0, safety = 0 WHERE variant_id = (SELECT id FROM product_variants WHERE public_id = ?)",
    h.variant,
  )
const rows = (h: Harness) =>
  h.one<number>("SELECT count(*) FROM bia_back_in_stock_subscriptions WHERE notified_at IS NULL")

describe("shop back-in-stock", () => {
  it("rate-limits sign-ups as a form, the page-render status read as plain API", () => {
    expect(routeGroup("/rpc/shop/backInStock/subscribe")).toBe("form")
    expect(routeGroup("/rpc/shop/backInStock/status")).toBe("api")
  })

  it("answers 404 until enabled, then signs up without revealing a repeat", async () => {
    const h = await commerceHarness(closers)
    const input = { variantId: h.variant, email: "ada@example.com" }
    expect((await h.client().call("shop/backInStock/subscribe", input)).status).toBe(404)
    expect((await h.client().call("shop/backInStock/status", {})).status).toBe(404)

    const adm = await admin(h)
    expect((await adm.call("admin/backInStock/subscriptions/demand", { limit: 10 })).status).toBe(
      404,
    )
    await adm.call("admin/backInStock/settings/update", { enabled: true })
    expect((await adm.call("admin/backInStock/settings/get", {})).json).toEqual({ enabled: true })
    expect((await h.client().call("shop/backInStock/status", {})).json).toEqual({ email: null })

    // Still in stock: the shopper can simply buy it.
    expect((await h.client().call("shop/backInStock/subscribe", input)).status).toBe(409)
    soldOut(h)
    const first = await h.client().call("shop/backInStock/subscribe", input)
    expect(first.status).toBe(200)
    expect(first.res.headers.get("cache-control")).toBe("no-store")
    const repeat = await h.client().call("shop/backInStock/subscribe", {
      ...input,
      email: "ADA@example.com",
    })
    expect(repeat.json).toEqual(first.json)
    expect(rows(h)).toBe(1)

    const bad = await h.client().call("shop/backInStock/subscribe", { ...input, email: "nope" })
    expect(bad.status).toBe(400)
    expect(
      (await h.client().call("shop/backInStock/subscribe", { ...input, variantId: "var_x" }))
        .status,
    ).toBe(404)

    const waiting = async () =>
      (await adm.call("admin/backInStock/subscriptions/demand", { limit: 10 })).json.items
    expect(first.json).toEqual({ ok: true, confirm: true })
    expect(await waiting()).toEqual([])

    // the mail goes out through the same handlers the server runs
    const signer = createEmailConfirmSigner(AUTH_SECRET)
    const handlers = createNotifyHandlers({
      confirm: signer,
      urls: { storefrontUrl: "https://shop.test" },
    })
    await runOutboxOnce(h.platform, handlers, { now: NOW, limit: 50 })
    const mail = JSON.parse(
      h.one<string>("SELECT payload FROM outbox WHERE payload LIKE '%email_confirm%'"),
    )
    expect(mail).toMatchObject({ recipient: "ada@example.com", data: { productName: "Pen" } })
    const link = new URL(mail.data.url)
    expect(link.pathname).toBe("/confirm-email")
    const confirm = async (token: string | null) =>
      (await h.client().call("shop/account/consent/confirm", { token })).json
    expect(await confirm("abc.def")).toEqual({ ok: false })
    expect(await confirm(link.searchParams.get("token"))).toEqual({ ok: true })
    expect(await waiting()).toEqual([expect.objectContaining({ variantId: h.variant, waiting: 1 })])
  })

  it("links a signed-in customer only to their own address", async () => {
    const h = await commerceHarness(closers)
    const adm = await admin(h)
    await adm.call("admin/backInStock/settings/update", { enabled: true })
    soldOut(h)
    const a = await signedIn(h, "a@example.com")
    expect((await a.call("shop/backInStock/status", {})).json).toEqual({ email: "a@example.com" })
    for (const email of ["A@example.com", "someone@example.com"]) {
      const answer = await a.call("shop/backInStock/subscribe", { variantId: h.variant, email })
      expect(answer.json).toEqual({ ok: true, confirm: email !== "A@example.com" })
    }
    const linked = h.one<string>(
      "SELECT group_concat(email) FROM bia_back_in_stock_subscriptions WHERE customer_id IS NOT NULL",
    )
    expect(linked).toBe("a@example.com")
    const confirmed =
      "SELECT group_concat(email) FROM bia_back_in_stock_subscriptions WHERE confirmed_at IS NOT NULL"
    expect(h.one<string>(confirmed)).toBe("a@example.com")
  })
})
