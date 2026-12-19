import { describeOnTargets } from "@openmers/test-utils"
import type Database from "better-sqlite3"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { seed } from "../../fulfillment/__testing__/seed"
import { getOrder } from "./getOrder"

function setup(getDb: () => Database.Database) {
  const s = seed(getDb())
  const db = getDb()
  const orderPublicId = db
    .prepare("SELECT public_id FROM orders WHERE id = ?")
    .pluck()
    .get(s.order) as string
  return { s, db, platform: sqlitePlatform(db), orderPublicId }
}

describeOnTargets("getOrder JSON columns", (getDb) => {
  it("parses valid shipping address and personalization JSON unchanged", async () => {
    const { s, db, platform, orderPublicId } = setup(getDb)
    db.prepare("UPDATE orders SET shipping_address = ? WHERE id = ?").run(
      JSON.stringify({ city: "Istanbul" }),
      s.order,
    )
    db.prepare("UPDATE order_lines SET personalization = ? WHERE order_id = ?").run(
      JSON.stringify({ note: "gift" }),
      s.order,
    )
    const order = await getOrder(platform, { orderPublicId, channelId: s.channel })
    expect(order?.shippingAddress).toEqual({ city: "Istanbul" })
    expect(order?.lines[0]?.personalization).toEqual({ note: "gift" })
  })

  it("falls back to null for malformed shipping address and personalization JSON", async () => {
    const { s, db, platform, orderPublicId } = setup(getDb)
    db.prepare("UPDATE orders SET shipping_address = ? WHERE id = ?").run("{broken", s.order)
    db.prepare("UPDATE order_lines SET personalization = ? WHERE order_id = ?").run(
      "{broken",
      s.order,
    )
    const order = await getOrder(platform, { orderPublicId, channelId: s.channel })
    expect(order?.shippingAddress).toBeNull()
    expect(order?.lines[0]?.personalization).toBeNull()
  })
})
