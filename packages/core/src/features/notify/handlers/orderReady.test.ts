import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { markDelivered, markShipped } from "../../fulfillment"
import {
  base,
  eventJob,
  handlerFor,
  NOW,
  notifyCount,
  notifyJob,
  run,
} from "../__testing__/notifyHarness"
import { createNotifyHandlers } from "./index"

describeOnTargets("order_ready", (getDb) => {
  it("tells the customer where to collect the order, and is silent once it is collected", async () => {
    const { s, db, platform, ctx } = base(getDb)
    run(db, "UPDATE stock_locations SET address_line1 = '1 Main St', city = 'Springfield'")
    const method = run(
      db,
      `INSERT INTO shipping_methods (public_id, name, description, calculator_code, calculator_args,
         tax_category_id, pickup_location_id, created_at, updated_at)
       VALUES ('shm_1', 'Pickup', 'Open 10-18', 'flat', '{}',
         (SELECT id FROM tax_categories LIMIT 1), ?, ?, ?)`,
      s.location,
      NOW,
      NOW,
    )
    run(
      db,
      `INSERT INTO order_shipping_lines (order_id, shipping_method_id, method_name, amount)
       VALUES (?, ?, 'Pickup', 0)`,
      s.order,
      method,
    )
    run(
      db,
      `UPDATE orders SET shipping_address = '{"phone":"+12125550100","country":"US"}' WHERE id = ?`,
      s.order,
    )
    const id = run(
      db,
      `INSERT INTO fulfillments (public_id, order_id, location_id, kind, state, handler_code,
         created_at, updated_at) VALUES ('ful_1', ?, ?, 'physical', 'pending', 'manual', ?, ?)`,
      s.order,
      s.location,
      NOW,
      NOW,
    )
    run(
      db,
      "INSERT INTO fulfillment_lines (fulfillment_id, order_line_id, quantity) VALUES (?, ?, 3)",
      id,
      s.line,
    )
    const handlers = createNotifyHandlers({
      sms: async () => ({ send: async () => ({ providerId: "sms_1" }) }),
    })
    const deliver = async (event: string) =>
      handlerFor(handlers, event)(eventJob(db, event), { platform, now: NOW })

    await markShipped(ctx, { fulfillmentPublicId: "ful_1" })
    await deliver("fulfillment.shipped")
    expect(notifyCount(db, "order_shipped")).toBe(0)
    expect(notifyJob(db).payload).toMatchObject({
      type: "order_ready",
      data: { place: "Main", address: "1 Main St, Springfield", note: "Open 10-18" },
    })
    // the mail and the message to their phone
    expect(notifyCount(db, "order_ready")).toBe(2)

    await markDelivered(ctx, { fulfillmentPublicId: "ful_1" })
    await deliver("fulfillment.delivered")
    expect(notifyCount(db, "order_delivered")).toBe(0)
    expect(notifyCount(db, "order_ready")).toBe(2)
  })
})
