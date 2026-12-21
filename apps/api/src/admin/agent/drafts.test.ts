import { afterEach, describe, expect, it } from "vitest"
import { fakeProvider } from "../../features/agent/__testing__/fakeProvider"
import { addAdmin, closeAll, harness, type Json, OWNER, settle } from "./__testing__/harness"

afterEach(closeAll)

const PRODUCT = {
  translations: [{ lang: "en", name: "Agent tee", slug: "agent-tee" }],
  variants: [{ sku: "AT-1", taxCategoryCode: "standard" }],
}
const PROMOTION = { name: "Agent promo" }
const METHOD = {
  code: "cod_agent",
  name: "Agent cash",
  handlerCode: "cashOnDelivery",
  handlerArgs: { fee: 0 },
}

function createDrafts(extra?: { text?: string }) {
  return fakeProvider([
    {
      calls: [
        ["products_create", JSON.stringify(PRODUCT)],
        ["promotions_create", JSON.stringify(PROMOTION)],
        ["payment_methods_create", JSON.stringify(METHOD)],
      ],
    },
    { text: extra?.text ?? "Drafts ready." },
  ])
}

async function runAgent(
  call: (p: string, i?: unknown) => Promise<{ body: Json; status: number }>,
  text: string,
) {
  const { body: session } = await call("agent/sessions/create", {})
  expect((await call("agent/send", { sessionId: session.id, text })).status).toBe(200)
  return settle(call, session.id)
}

describe("admin agent drafts", () => {
  it("lists drafts from agent turns and publishes them with agent:publish", async () => {
    const { provider } = createDrafts()
    const h = await harness({ provider, effort: "high" })
    await runAgent(h.call, "make drafts")
    const listed = await h.call("agent/drafts/list")
    expect(listed.status).toBe(200)
    const items = listed.body.items as {
      kind: string
      publicId: string
      name: string
      sessionId: string
    }[]
    expect(items.map((item) => item.kind).sort()).toEqual(["paymentMethod", "product", "promotion"])
    expect(items.find((item) => item.kind === "product")?.name).toBe("Agent tee")
    expect(items.find((item) => item.kind === "promotion")?.name).toBe("Agent promo")
    expect(items.find((item) => item.kind === "paymentMethod")?.name).toBe("Agent cash")
    expect(items.every((item) => item.sessionId.startsWith("ags_"))).toBe(true)

    const published = await h.call("agent/drafts/publish", {
      items: items.map(({ kind, publicId }) => ({ kind, publicId })),
    })
    expect(published.status).toBe(200)
    expect(published.body.items).toEqual(
      items.map(({ kind, publicId }) => ({ kind, publicId, ok: true })),
    )
    const product = items.find((item) => item.kind === "product")
    const promotion = items.find((item) => item.kind === "promotion")
    const method = items.find((item) => item.kind === "paymentMethod")
    expect((await h.call("products/get", { publicId: product?.publicId })).body.status).toBe(
      "active",
    )
    expect((await h.call("promotions/get", { publicId: promotion?.publicId })).body.enabled).toBe(
      true,
    )
    expect((await h.call("paymentMethods/get", { code: method?.publicId })).body.enabled).toBe(true)
    expect((await h.call("agent/drafts/list")).body.items).toEqual([])
  })

  it("refuses publishing without agent:publish while the draft is listed", async () => {
    const { provider } = createDrafts()
    const h = await harness({ provider, effort: "high" })
    await addAdmin(h.sqlite, {
      code: "drafter",
      email: "drafter@example.com",
      password: "drafter-pass-1",
      permissions: ["agent:use", "products:write", "promotions:write", "settings:write"],
    })
    expect(
      (await h.call("auth/login", { email: "drafter@example.com", password: "drafter-pass-1" }))
        .status,
    ).toBe(200)
    await runAgent(h.call, "make drafts")
    const listed = await h.call("agent/drafts/list")
    expect(listed.status).toBe(200)
    expect(listed.body.items).toHaveLength(3)
    const item = listed.body.items[0] as { kind: string; publicId: string }
    const published = await h.call("agent/drafts/publish", {
      items: [{ kind: item.kind, publicId: item.publicId }],
    })
    expect(published.status).toBe(403)
    expect((await h.call("agent/drafts/list")).body.items).toHaveLength(3)
  })

  it("refuses to publish an item that is not an agent draft", async () => {
    const { provider } = createDrafts()
    const h = await harness({ provider, effort: "high" })
    await runAgent(h.call, "make drafts")
    const published = await h.call("agent/drafts/publish", {
      items: [{ kind: "product", publicId: "prd_not_a_draft" }],
    })
    expect(published.status).toBe(200)
    expect(published.body.items[0]).toMatchObject({ ok: false, error: "not an agent draft" })
  })

  it("reports a per-item error when the caller lacks the normal write permission", async () => {
    const { provider } = createDrafts()
    const h = await harness({ provider, effort: "high" })
    await runAgent(h.call, "make drafts")
    const product = (await h.call("agent/drafts/list")).body.items.find(
      (item: { kind: string }) => item.kind === "product",
    ) as { publicId: string }
    await addAdmin(h.sqlite, {
      code: "publisher",
      email: "publisher@example.com",
      password: "publisher-pass-1",
      permissions: ["agent:use", "agent:publish"],
    })
    expect(
      (await h.call("auth/login", { email: "publisher@example.com", password: "publisher-pass-1" }))
        .status,
    ).toBe(200)
    const published = await h.call("agent/drafts/publish", {
      items: [{ kind: "product", publicId: product.publicId }],
    })
    expect(published.status).toBe(200)
    expect(published.body.items).toHaveLength(1)
    expect(published.body.items[0]).toMatchObject({ ok: false })
    expect(published.body.items[0].error).toBeTruthy()
    const status = h.sqlite.write
      .prepare("SELECT status FROM products WHERE public_id = ?")
      .pluck()
      .get(product.publicId)
    expect(status).toBe("draft")
    // Owner can still publish; the rejected item left the row untouched.
    await h.call("auth/login", { email: OWNER.email, password: OWNER.password })
    const ok = await h.call("agent/drafts/publish", {
      items: [{ kind: "product", publicId: product.publicId }],
    })
    expect(ok.body.items[0]).toMatchObject({ ok: true })
  })

  it("lists undone drafts within 7 days and recovers soft-deleted creations", async () => {
    const { provider } = createDrafts()
    const h = await harness({ provider, effort: "high" })
    const { body: session } = await h.call("agent/sessions/create", {})
    expect(
      (await h.call("agent/send", { sessionId: session.id, text: "make drafts" })).status,
    ).toBe(200)
    const view = await settle(h.call, session.id)
    const seq = view.messages[0].seq as number
    const undone = await h.call("agent/undo", { sessionId: session.id, messageSeq: seq })
    expect(undone.body).toEqual({ undone: 3, skipped: [] })

    const listed = await h.call("agent/drafts/recoverable")
    expect(listed.status).toBe(200)
    const items = listed.body.items as {
      kind: string
      publicId: string
      name: string
      sessionId: string
      undoneAt: number
    }[]
    expect(items.map((item) => item.kind)).toEqual(["product"])
    const first = items[0] as { kind: string; publicId: string; name: string }
    expect(first.name).toBe("Agent tee")
    expect(listed.body.skippedKinds).toEqual(["promotion", "paymentMethod"])

    // A live product took the SKU meanwhile: the restore is refused with a clear conflict.
    const taken = await h.call("products/create", {
      ...PRODUCT,
      translations: [{ lang: "en", name: "Taken", slug: "taken" }],
    })
    expect(taken.status).toBe(200)
    const blocked = await h.call("agent/drafts/recover", {
      kind: "product",
      publicId: first.publicId,
    })
    expect(blocked.status).toBe(409)
    h.sqlite.write
      .prepare("UPDATE product_variants SET sku = 'AT-2' WHERE deleted_at IS NULL")
      .run()

    const recovered = await h.call("agent/drafts/recover", {
      kind: "product",
      publicId: first.publicId,
    })
    expect(recovered.body).toEqual({
      kind: "product",
      publicId: first.publicId,
      ok: true,
    })
    expect((await h.call("products/get", { publicId: first.publicId })).status).toBe(200)
    expect((await h.call("agent/drafts/recoverable")).body.items).toEqual([])

    // An undone call older than 7 days drops out of the recovery list.
    h.sqlite.write
      .prepare(
        "UPDATE agent_tool_calls SET undone_at = ?, status = 'done' WHERE undone_at IS NOT NULL",
      )
      .run(Date.now() - 8 * 24 * 60 * 60 * 1000)
    expect((await h.call("agent/drafts/recoverable")).body.items).toEqual([])
  })
})
