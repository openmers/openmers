import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { base, NOW, run } from "../../notify/__testing__/notifyHarness"
import { RETURN_RULES_KEY } from "../../settings/returnRules"
import { isFinalSale } from "./finalSale"

describeOnTargets("final sale products", (getDb) => {
  it("follows the label the channel chose", async () => {
    const { db, platform, s } = base(getDb)
    run(db, `UPDATE products SET tags = '["last"]'`)
    const { public_id: product } = db.prepare("SELECT public_id FROM products LIMIT 1").get() as {
      public_id: string
    }
    const input = { productPublicId: product, channelId: s.channel }
    expect(await isFinalSale(platform, input)).toBe(false)
    const rule = (scope: string, id: number, finalSaleTag: string) =>
      run(
        db,
        "INSERT INTO settings (scope, scope_id, key, value, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
        scope,
        id,
        RETURN_RULES_KEY,
        JSON.stringify({ restockingPercent: 0, shippingFee: 0, finalSaleTag }),
        NOW,
        NOW,
      )
    rule("global", 0, "last")
    expect(await isFinalSale(platform, input)).toBe(true)
    // the channel's own rule wins
    rule("channel", s.channel, "")
    expect(await isFinalSale(platform, input)).toBe(false)
  })
})
