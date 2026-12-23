import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { promoHarness } from "../../promotions/admin/__testing__/harness"
import { createPromotion } from "../../promotions/admin/createPromotion"
import { createPromotionCodes } from "../../promotions/admin/promotionCodes"
import { loaderFor } from "./loaders"
import { HEADERS } from "./rows"

describeOnTargets("promotion export", (getDb) => {
  it("writes the promotions of the channel, one row each", async () => {
    const s = await promoHarness(getDb())
    const { publicId } = await createPromotion(s.ctx, { name: "VIP", usageLimit: 5 })
    await createPromotionCodes(s.ctx, { publicId, count: 2 })
    await createPromotion({ ...s.ctx, channel: s.channelB }, { name: "Elsewhere" })
    const rows = await loaderFor(s.p, "promotions", s.channelA.id, null)(0, 10)
    expect(rows.map((row) => row.cells)).toEqual([
      [publicId, "VIP", null, 2, "yes", null, null, 0, 5, null, "0.00", "USD"],
    ])
    expect(rows[0]?.cells).toHaveLength(HEADERS.promotions.length)
  })
})
