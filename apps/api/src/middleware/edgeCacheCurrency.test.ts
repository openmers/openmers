import { describe, expect, it } from "vitest"
import { channel, HOST, harness } from "./edgeCacheHarness"

describe("edgeCache currency segments", () => {
  it("never answers one currency's prices with another's", async () => {
    const h = harness([channel({ publicId: "chn_1", code: "main", currencies: ["USD", "TRY"] })])
    const get = async (currency?: string) => {
      const res = await h.app.request(`http://${HOST}/api/catalog/related?product=x`, {
        headers: currency ? { "x-openmers-currency": currency } : {},
      })
      await h.flush()
      return [res.headers.get("x-om-edge"), await res.text()]
    }

    expect(await get("USD")).toEqual(["miss", "USD"])
    expect(await get("TRY")).toEqual(["miss", "TRY"])
    expect(await get("try")).toEqual(["hit", "TRY"])
    // Unknown or missing: the channel default's entry, so made-up values cannot fill the cache.
    expect(await get("XXX")).toEqual(["hit", "USD"])
    expect(await get()).toEqual(["hit", "USD"])
    expect(h.entries.size).toBe(2)
  })
})
