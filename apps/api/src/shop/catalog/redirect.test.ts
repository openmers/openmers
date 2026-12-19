import { createRedirect } from "@openmers/core"
import { describe, expect, it } from "vitest"
import { harness } from "./catalogHarness"

const NOW = 1_700_000_000_000

describe("shop catalog redirect", () => {
  it("returns the redirect target for a known storefront path", async () => {
    const h = await harness()
    await createRedirect(
      {
        platform: h.platform,
        channel: h.channel,
        actor: { type: "admin", id: 1, permissions: new Set<string>() },
        now: NOW,
        requestId: "req_redirect",
      },
      { fromPath: "/old", toPath: "/new", status: 302 },
    )

    const res = await h.call("redirect", { path: "/old" })
    expect(res.status).toBe(200)
    expect(res.json).toEqual({ to: "/new", status: 302 })

    const get = await h.get("redirect?path=/old")
    expect(get.status).toBe(200)
    expect(await get.json()).toEqual({ to: "/new", status: 302 })
  })

  it("answers 404 for an unknown path", async () => {
    const h = await harness()
    const res = await h.call("redirect", { path: "/missing" })
    expect(res.status).toBe(404)
    expect(res.json).toMatchObject({ code: "NOT_FOUND" })
  })
})
