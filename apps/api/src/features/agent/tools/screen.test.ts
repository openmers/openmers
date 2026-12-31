import { describe, expect, it, vi } from "vitest"
import { fakeProvider } from "../__testing__/fakeProvider"
import { NOW, started, tools } from "../__testing__/loopHarness"
import { runLoop } from "../loop"
import { truncate } from "./schema"
import { openScreen, SCREEN_TOOL, screenDef } from "./screen"

describe("pages the assistant opens", () => {
  it("opens a page that exists and refuses an address that leads nowhere", () => {
    expect(openScreen('{"path":"/settings/tax"}')).toMatchObject({ ok: true })
    for (const args of ['{"path":"/settings/taxes"}', "{}", "null", "x"]) {
      expect(openScreen(args)).toMatchObject({ ok: false, summary: "error: INVALID_INPUT" })
    }
  })

  it("tells the stock list from the stock settings and says the page is not seen", () => {
    expect(screenDef.function.description).toContain("/stock (stock list of all products")
    expect(screenDef.function.description).toContain("the stock list itself is /stock")
    expect(openScreen('{"path":"/stock"}').content).toContain("do not see this page")
    expect(openScreen('{"path":"/stock/orders/new?kind=purchase"}')).toMatchObject({ ok: true })
  })

  it("answers the call in the loop without asking the shop", async () => {
    const { platform, held } = await started("where are the tax rates?")
    const { provider, requests } = fakeProvider([
      { calls: [[SCREEN_TOOL, '{"path":"/settings/tax"}']] },
      { text: "There." },
    ])
    const invoke = vi.fn(async () => ({}))
    await runLoop({ platform, provider, tools, invoke, effort: "high", now: () => NOW }, held)
    expect(invoke).not.toHaveBeenCalled()
    expect(JSON.stringify(requests[1]?.messages)).toContain("opened")
  })

  it("shows a list of short rows whole and cuts a heavy one", () => {
    const countries = Array.from({ length: 33 }, (_, index) => ({ country: `C${index}` }))
    expect(truncate(countries)).toHaveLength(33)
    const heavy = countries.map((row) => ({ ...row, text: "x".repeat(300) }))
    expect(truncate(heavy)).toHaveLength(21)
  })
})
