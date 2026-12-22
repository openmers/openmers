import { describe, expect, it } from "vitest"
import { channel, HOST, harness } from "./edgeCacheHarness"

const url = `http://${HOST}/api/health`
const shop = () => channel({ publicId: "chn_1", code: "main" })

describe("edgeCacheFirst", () => {
  it("answers a hit without reading the channel table, until the remembered one is old", async () => {
    const clock = { now: 1_000 }
    const h = harness([shop()], clock)
    await h.app.request(url)
    await h.flush()
    expect(h.tableReads()).toBe(1)

    const hit = await h.app.request(url)
    expect(hit.headers.get("x-om-edge")).toBe("hit")
    expect(hit.headers.get("cache-control")).toContain("public")
    expect(h.tableReads()).toBe(1)

    clock.now += 5_000
    expect((await h.app.request(url)).headers.get("x-om-edge")).toBe("hit")
    expect(h.tableReads()).toBe(2)
  })

  it("reads the current table on a miss and for a signed-in visitor", async () => {
    const h = harness([shop()])
    await h.app.request(url)
    await h.flush()

    await h.app.request(`${url}?other=1`)
    expect(h.tableReads()).toBe(2)
    const session = await h.app.request(url, { headers: { cookie: "om_s=customer" } })
    expect(session.headers.get("x-om-edge")).toBeNull()
    expect(h.tableReads()).toBe(3)
  })

  it("gives the storefront's own cache a fresh answer with its tags", async () => {
    const h = harness([shop()])
    await h.app.request(url)
    await h.flush()
    const answer = await h.app.request(url, { headers: { "x-openmers-front-cache": "1" } })
    expect(answer.headers.get("x-om-edge")).toBe("miss")
    expect(answer.headers.get("cache-tag")).toBeTruthy()
  })
})
