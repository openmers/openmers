import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { NOW, seed } from "../__testing__/seed"
import { approveReturn } from "./approveReturn"
import { receiveReturn } from "./receiveReturn"
import { requestReturn } from "./requestReturn"

describeOnTargets("receiveReturn restock without a stock level", (getDb) => {
  const setup = () => {
    const db = getDb()
    const s = seed(db)
    const fulfillment = s.run(
      `INSERT INTO fulfillments (public_id, order_id, location_id, kind, state, handler_code,
         delivered_at, created_at, updated_at) VALUES ('ful_1', ?, ?, 'physical', 'delivered',
         'manual', ?, ?, ?)`,
      s.order,
      s.location,
      NOW,
      NOW,
      NOW,
    )
    s.run(
      "INSERT INTO fulfillment_lines (fulfillment_id, order_line_id, quantity) VALUES (?, ?, 3)",
      fulfillment,
      s.line,
    )
    const ctx = {
      platform: sqlitePlatform(db),
      now: NOW,
      actor: { type: "admin" as const, id: 1, permissions: new Set<string>() },
      requestId: "req-1",
      channelId: s.channel,
    }
    const one = (query: string, ...args: unknown[]) =>
      db
        .prepare(query)
        .pluck()
        .get(...args)
    const receive = async () => {
      const { publicId } = await requestReturn(ctx, {
        orderPublicId: String(one("SELECT public_id FROM orders WHERE id = ?", s.order)),
        lines: [
          {
            orderLinePublicId: String(
              one("SELECT public_id FROM order_lines WHERE id = ?", s.line),
            ),
            quantity: 1,
          },
        ],
        kind: "other",
      })
      await approveReturn(ctx, { returnPublicId: publicId })
      await receiveReturn(ctx, {
        returnPublicId: publicId,
        restock: [
          {
            orderLinePublicId: String(
              one("SELECT public_id FROM order_lines WHERE id = ?", s.line),
            ),
            restockable: true,
          },
        ],
      })
      return String(one("SELECT state FROM returns WHERE public_id = ?", publicId))
    }
    return { db, s, one, receive }
  }

  it("writes no movement and no stock change when the level row is gone", async () => {
    const { db, s, one, receive } = setup()
    db.prepare("DELETE FROM stock_levels WHERE variant_id = ?").run(s.variant)
    expect(await receive()).toBe("received")
    expect(one("SELECT COUNT(*) FROM stock_movements WHERE kind = 'return'")).toBe(0)
  })

  it("writes one movement and increments on_hand when the level exists", async () => {
    const { s, one, receive } = setup()
    const before = Number(one("SELECT on_hand FROM stock_levels WHERE variant_id = ?", s.variant))
    expect(await receive()).toBe("received")
    expect(one("SELECT COUNT(*) FROM stock_movements WHERE kind = 'return'")).toBe(1)
    expect(
      Number(one("SELECT on_hand FROM stock_levels WHERE variant_id = ?", s.variant)),
    ).toBeGreaterThan(before)
  })
})
