import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { enqueueStatement } from "../../outbox"
import {
  base,
  eventJob,
  handlerFor,
  NOW,
  notifyRecipients,
  one,
  run,
} from "../__testing__/notifyHarness"
import { createNotifyHandlers } from "./index"

describeOnTargets("mails to the packing partner", (getDb) => {
  it("tells each location with an address what leaves from there, and that it is cancelled", async () => {
    const { db, platform, s, orderPublicId } = base(getDb)
    const send = async (event: string) => {
      await platform.atomic([
        enqueueStatement(
          platform.db,
          { kind: "event", event, payload: { order: orderPublicId } },
          NOW,
        ),
      ])
      const deliver = handlerFor(createNotifyHandlers(), event)
      const job = eventJob(db, event)
      await deliver(job, { platform, now: NOW })
      await deliver(job, { platform, now: NOW })
    }
    run(
      db,
      `UPDATE orders SET shipping_address = '{"name":"Ada","line1":"1 Street","city":"Berlin","countryCode":"DE","phone":"+491"}'`,
    )
    await send("order.placed")
    expect(notifyRecipients(db, "warehouse_order")).toEqual([])

    run(db, "UPDATE stock_locations SET fulfillment_email = 'pack@example.com'")
    run(db, "UPDATE stock_levels SET bin = 'A-04'")
    run(db, "UPDATE orders SET payment_status = 'awaiting'")
    await send("order.placed")
    expect(notifyRecipients(db, "warehouse_order")).toEqual([])

    run(db, "UPDATE orders SET payment_status = 'paid'")
    await send("order.placed")
    expect(notifyRecipients(db, "warehouse_order")).toEqual(["pack@example.com"])
    const mail = JSON.parse(
      one<string>(
        db,
        `SELECT json_extract(payload, '$.data') FROM outbox WHERE json_extract(payload, '$.type') = 'warehouse_order'`,
      ),
    )
    expect(mail).toMatchObject({
      location: "Main",
      phone: "+491",
      lines: [{ name: "Item", sku: "SKU", quantity: 3, shelf: "A-04" }],
    })

    // a second warehouse without an address covers part of the line: only the first one's part is told
    const other = run(
      db,
      "INSERT INTO stock_locations (public_id, name, created_at, updated_at) VALUES ('loc_2', 'Far', 1, 1)",
    )
    run(
      db,
      "UPDATE order_lines SET stock_sources = ? WHERE id = ?",
      JSON.stringify([
        { variantId: s.variant, locationId: s.location, units: 2 },
        { variantId: s.variant, locationId: other, units: 1 },
      ]),
      s.line,
    )
    await send("order.cancelled")
    expect(notifyRecipients(db, "warehouse_order_cancelled")).toEqual(["pack@example.com"])
    const cancelled = one<string>(
      db,
      `SELECT json_extract(payload, '$.data.lines') FROM outbox WHERE json_extract(payload, '$.type') = 'warehouse_order_cancelled'`,
    )
    expect(JSON.parse(cancelled)).toMatchObject([{ sku: "SKU-1", quantity: 2 }])
  })
})
