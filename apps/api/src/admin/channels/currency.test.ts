import { describe, expect, it } from "vitest"
import { twoChannels } from "../__testing__/twoChannels"

describe("admin.channels currency change", () => {
  it("previews and changes only a channel the admin manages", async () => {
    const t = await twoChannels()
    const preview = { id: "chn_main", currency: "TRY", rate: 40 }
    expect((await t.asB("channels/previewCurrency", preview)).status).toBe(403)
    const plan = await t.asOwner("channels/previewCurrency", preview)
    expect(plan).toMatchObject({ status: 200, body: { from: "USD", to: "TRY", items: [] } })
    const input = { ...preview, version: plan.body.version }
    expect((await t.asB("channels/changeCurrency", input)).status).toBe(403)
    expect(await t.asOwner("channels/changeCurrency", { ...input, currency: "USD" })).toMatchObject(
      {
        status: 400,
      },
    )
    expect((await t.asOwner("channels/changeCurrency", { ...input, removeOld: true })).status).toBe(
      200,
    )
    const stale = { ...input, currency: "EUR", rate: 1 }
    expect((await t.asOwner("channels/changeCurrency", stale)).status).toBe(409)
  })
})
