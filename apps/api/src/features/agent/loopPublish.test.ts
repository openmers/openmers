import { listAgentMessages, listAgentToolCalls } from "@openmers/core"
import { describe, expect, it, vi } from "vitest"
import { fakeProvider } from "./__testing__/fakeProvider"
import { NOW, started, tools } from "./__testing__/loopHarness"
import { runLoop } from "./loop"

describe("agent loop publish", () => {
  it("refuses publishing without agent:publish but allows a draft write", async () => {
    const { platform, held } = await started("prepare drafts")
    const invoke = vi.fn(async (path: readonly string[], _input?: unknown) => {
      if (path.join(".") === "admin.products.create") {
        return { ok: true, publicId: "prod_new", version: 0 }
      }
      return { ok: true, publicId: "prod_1", version: 1 }
    })
    const { provider } = fakeProvider([
      {
        calls: [
          [
            "products_create",
            JSON.stringify({
              status: "active",
              translations: [{ lang: "en", name: "N", slug: "n" }],
              variants: [{ sku: "N-1", taxCategoryCode: "standard" }],
            }),
          ],
        ],
      },
      {
        calls: [
          [
            "products_update",
            JSON.stringify({ publicId: "prod_1", version: 0, patch: { status: "active" } }),
          ],
        ],
      },
      {
        calls: [
          [
            "products_create",
            JSON.stringify({
              translations: [{ lang: "en", name: "N", slug: "n" }],
              variants: [{ sku: "N-1", taxCategoryCode: "standard" }],
            }),
          ],
        ],
      },
      { text: "ok" },
    ])
    await runLoop({ platform, provider, tools, invoke, effort: "high", now: () => NOW }, held)
    expect(invoke).toHaveBeenCalledTimes(2)
    expect(invoke.mock.calls[0]?.[1]).toMatchObject({ status: "draft" })
    const calls = await listAgentToolCalls(platform, held.sessionId)
    expect(calls[0]).toMatchObject({ name: "products_create", status: "done" })
    expect(calls[1]).toMatchObject({ name: "products_update", status: "failed" })
    expect(calls[2]?.undo).toEqual({
      kind: "product.create",
      publicId: "prod_new",
      versionAfter: 0,
    })
    const messages = await listAgentMessages(platform, held.sessionId)
    expect(JSON.stringify(messages)).toContain("needs agent:publish")
  })
  it("allows publishing with agent:publish", async () => {
    const { platform, held } = await started("publish product")
    const invoke = vi.fn(async () => ({ ok: true, publicId: "prod_1", version: 1 }))
    const { provider } = fakeProvider([
      {
        calls: [
          [
            "products_update",
            JSON.stringify({ publicId: "prod_1", version: 0, patch: { status: "active" } }),
          ],
        ],
      },
      { text: "published" },
    ])
    await runLoop(
      { platform, provider, tools, invoke, effort: "high", now: () => NOW, canPublish: true },
      held,
    )
    expect(invoke).toHaveBeenCalledWith(
      ["admin", "products", "update"],
      expect.objectContaining({ patch: { status: "active" } }),
    )
  })
})
