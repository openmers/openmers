import { describeOnTargets } from "@openmers/test-utils"
import type Database from "better-sqlite3"
import { expect, it } from "vitest"
import { cancelOrder, type OrderAdminCtx } from "../../orders"
import {
  base,
  eventJob,
  handlerFor,
  NOW,
  notifyCount,
  notifyJob,
  notifyRecipients,
  one,
} from "../__testing__/notifyHarness"
import { createDeliveryHandler } from "./delivery"
import { createNotifyHandlers } from "./index"

const cancel = (ctx: OrderAdminCtx, orderPublicId: string) =>
  cancelOrder({ ...ctx, now: NOW + 5 }, { orderPublicId, methodOf: () => undefined })

const refundedFlag = (db: Database.Database) =>
  one<number>(
    db,
    `SELECT json_extract(payload, '$.data.refunded') FROM outbox
     WHERE kind = 'notify' AND json_extract(payload, '$.type') = 'order_cancelled'`,
  )

describeOnTargets("order_cancelled", (getDb) => {
  it("a paid cancellation sends one refund e-mail and nothing on a retry", async () => {
    const { db, platform, ctx, orderPublicId } = base(getDb)
    expect((await cancel(ctx, orderPublicId)).cancelled).toBe(true)

    const handlers = createNotifyHandlers()
    const job = eventJob(db, "order.cancelled")
    await handlerFor(handlers, "order.cancelled")(job, { platform, now: NOW })
    await handlerFor(handlers, "order.cancelled")(job, { platform, now: NOW })
    expect(notifyCount(db, "order_cancelled")).toBe(1)
    expect(refundedFlag(db)).toBe(1)

    let sends = 0
    const deliver = createDeliveryHandler({
      email: {
        send: async () => {
          sends += 1
          return { providerId: `p-${sends}` }
        },
      },
    })
    const notify = notifyJob(db)
    await deliver(notify, { platform, now: NOW })
    await deliver(notify, { platform, now: NOW })
    expect(sends).toBe(1)
  })

  it("an unpaid cancellation says nothing was charged", async () => {
    const { s, db, platform, ctx, orderPublicId } = base(getDb)
    db.prepare("UPDATE orders SET payment_status = 'awaiting' WHERE id = ?").run(s.order)
    expect((await cancel(ctx, orderPublicId)).cancelled).toBe(true)

    await handlerFor(createNotifyHandlers(), "order.cancelled")(eventJob(db, "order.cancelled"), {
      platform,
      now: NOW,
    })
    expect(notifyCount(db, "order_cancelled")).toBe(1)
    expect(refundedFlag(db)).toBe(0)
  })

  it("sends nothing when the order has no customer e-mail", async () => {
    const { s, db, platform, ctx, orderPublicId } = base(getDb)
    db.prepare(
      "UPDATE customers SET email = '' WHERE id = (SELECT customer_id FROM orders WHERE id = ?)",
    ).run(s.order)
    expect((await cancel(ctx, orderPublicId)).cancelled).toBe(true)

    await handlerFor(createNotifyHandlers(), "order.cancelled")(eventJob(db, "order.cancelled"), {
      platform,
      now: NOW,
    })
    expect(notifyCount(db, "order_cancelled")).toBe(0)
  })

  it("tells the owner about a buyer's cancellation, not about their own", async () => {
    const { db, platform, ctx, orderPublicId } = base(getDb)
    db.exec(`INSERT INTO admin_users (id, public_id, name, email, status, created_at, updated_at)
        VALUES (90, 'adm_1', 'Owner', 'owner@example.com', 'active', 1, 1);
      INSERT INTO roles (id, public_id, code, name, is_system, created_at, updated_at)
        VALUES (90, 'role_super', 'SuperAdmin', 'SuperAdmin', 1, 1, 1);
      INSERT INTO admin_role_assignments (admin_user_id, role_id, created_at) VALUES (90, 90, 1);`)
    await cancel(ctx, orderPublicId)
    const deliver = () =>
      handlerFor(createNotifyHandlers(), "order.cancelled")(eventJob(db, "order.cancelled"), {
        platform,
        now: NOW,
      })
    await deliver()
    expect(notifyRecipients(db, "order_cancelled_admin")).toEqual([])
    db.exec(`UPDATE order_events SET actor = '{"type":"customer","id":1}'`)
    await deliver()
    expect(notifyRecipients(db, "order_cancelled_admin")).toEqual(["owner@example.com"])
  })
})
