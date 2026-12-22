import { describe, expect, it } from "vitest"
import { harness } from "./catalogHarness"

describe("shop catalog language", () => {
  it("x-openmers-lang selects the product language and channelInfo lists the channel", async () => {
    const h = await harness()
    const info = await h.get("channel-info")
    expect(info.status).toBe(200)
    expect(info.headers.get("cache-control")).toMatch(/^public,/)
    expect(await info.json()).toEqual({
      code: "main",
      name: null,
      country: null,
      type: "b2c",
      defaultLang: "en",
      langs: ["en", "tr"],
      markets: [],
      checkoutFields: {
        company: "optional",
        addressLine2: "optional",
        phone: "optional",
        district: "optional",
        state: "optional",
        postalCode: "optional",
      },
      themeVars: {},
    })

    const tr = await h.get("product?slug=masa-lambasi", { "x-openmers-lang": "tr" })
    expect(tr.status).toBe(200)
    const trPage = (await tr.json()) as { product: { name: string } }
    expect(trPage.product.name).toBe("Masa Lambası")

    const en = await h.get("product?slug=desk-lamp", { "x-openmers-lang": "en" })
    expect(en.status).toBe(200)
    expect(((await en.json()) as { product: { name: string } }).product.name).toBe("Desk Lamp")
  })
})
