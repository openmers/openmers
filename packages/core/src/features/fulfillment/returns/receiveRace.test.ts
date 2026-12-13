import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { sqlitePlatform } from "../../__testing__/sqlitePlatform"
import { NOW, seed } from "../__testing__/seed"
import { approveReturn } from "./approveReturn"
import { receiveReturn } from "./receiveReturn"
import { requestReturn } from "./requestReturn"

describeOnTargets("receiveReturn race", (getDb) => {
  it("flags exactly one of two concurrently received last returns as completing the order", async () => {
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
    const orderPublicId = String(one("SELECT public_id FROM orders WHERE id = ?", s.order))
    const orderLinePublicId = String(one("SELECT public_id FROM order_lines WHERE id = ?", s.line))
    const ids: string[] = []
    for (const quantity of [1, 2]) {
      const { publicId } = await requestReturn(ctx, {
        orderPublicId,
        lines: [{ orderLinePublicId, quantity }],
        kind: "withdrawal",
      })
      await approveReturn(ctx, { returnPublicId: publicId })
      ids.push(publicId)
    }

    await Promise.all(ids.map((id) => receiveReturn(ctx, { returnPublicId: id })))

    const flags = (
      db
        .prepare("SELECT payload FROM outbox WHERE event = 'return.refund_requested'")
        .pluck()
        .all() as string[]
    ).map((p) => JSON.parse(p).completesOrder)
    expect(flags.sort()).toEqual([false, true])
  })
})
