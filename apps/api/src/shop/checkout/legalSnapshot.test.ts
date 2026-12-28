import { TERMS_CONSENT } from "@openmers/contract"
import { afterEach, describe, expect, it } from "vitest"
import { commerceHarness, NOW } from "./testHarness"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

/** Published, channel-linked terms page with one English translation. */
function publishTerms(h: Awaited<ReturnType<typeof commerceHarness>>, role = "privacy") {
  const pageId = h.run(
    "INSERT INTO pages (public_id, status, published_at, version, created_at, updated_at) VALUES ('pg_0000000001', 'published', ?, 3, ?, ?)",
    NOW,
    NOW,
    NOW,
  )
  h.run(
    "INSERT INTO page_translations (page_id, lang, title, slug, created_at, updated_at) VALUES (?, 'en', 'Terms', 'terms', ?, ?)",
    pageId,
    NOW,
    NOW,
  )
  const channelId = h.one<number>("SELECT id FROM channels LIMIT 1")
  h.run(
    "INSERT INTO page_channels (page_id, channel_id, created_at) VALUES (?, ?, ?)",
    pageId,
    channelId,
    NOW,
  )
  h.run(
    "INSERT INTO settings (scope, scope_id, key, value, created_at, updated_at) VALUES ('global', 0, 'legal.pages', ?, ?, ?)",
    JSON.stringify({ [role]: "pg_0000000001" }),
    NOW,
    NOW,
  )
}

describe("checkout legal snapshot", () => {
  it("records the approved legal page version and terms consent on the order", async () => {
    const h = await commerceHarness(closers)
    publishTerms(h)
    const c = h.client()
    await c.call("shop/cart/addLine", { variant: h.variant, quantity: 1 })
    const r = await c.call(
      "shop/checkout/reserve",
      { paymentMethod: "cod", email: "guest@example.com", consents: [TERMS_CONSENT] },
      { "idempotency-key": "legal-key-0001" },
    )
    expect(r.status).toBe(200)
    const snapshot = JSON.parse(h.one<string>("SELECT legal_snapshot FROM orders"))
    expect(snapshot.legalPages).toEqual({ privacy: { pageId: "pg_0000000001", version: 3 } })
    expect(snapshot.consents).toEqual({ [TERMS_CONSENT]: NOW })
  })

  it("refuses checkout without the terms consent when the page is published", async () => {
    const h = await commerceHarness(closers)
    publishTerms(h)
    const c = h.client()
    await c.call("shop/cart/addLine", { variant: h.variant, quantity: 1 })
    const r = await c.call(
      "shop/checkout/reserve",
      { paymentMethod: "cod", email: "guest@example.com" },
      { "idempotency-key": "legal-key-0002" },
    )
    expect(r.status).toBe(400)
    expect(r.json.code).toBe("TERMS_REQUIRED")
    expect(h.one<number>("SELECT count(*) FROM checkout_reservations")).toBe(0)
  })

  it("asks for the same consent when only a distance sales agreement is published", async () => {
    const h = await commerceHarness(closers)
    publishTerms(h, "distance-sales")
    const c = h.client()
    await c.call("shop/cart/addLine", { variant: h.variant, quantity: 1 })
    const reserve = (consents: string[], key: string) =>
      c.call(
        "shop/checkout/reserve",
        { paymentMethod: "cod", email: "guest@example.com", consents },
        { "idempotency-key": key },
      )
    expect((await reserve([], "legal-key-0003")).json.code).toBe("TERMS_REQUIRED")
    expect((await reserve([TERMS_CONSENT], "legal-key-0004")).status).toBe(200)
  })

  it("asks for nothing when only the terms of use are published", async () => {
    const h = await commerceHarness(closers)
    publishTerms(h, "terms")
    const c = h.client()
    await c.call("shop/cart/addLine", { variant: h.variant, quantity: 1 })
    const r = await c.call(
      "shop/checkout/reserve",
      { paymentMethod: "cod", email: "guest@example.com" },
      { "idempotency-key": "legal-key-0005" },
    )
    expect(r.status).toBe(200)
  })
})
