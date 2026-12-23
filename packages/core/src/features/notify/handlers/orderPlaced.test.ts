import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import {
  base,
  enqueueOrderPlaced,
  eventJob,
  handlerFor,
  NOW,
  notifyCount,
  notifyRecipients,
  run,
} from "../__testing__/notifyHarness"
import { createNotifyHandlers } from "./index"

describeOnTargets("order.placed notifications", (getDb) => {
  it("payment_pending: an unpaid manual order sends payment_pending, not order_placed", async () => {
    const { db, platform, orderPublicId } = base(getDb)
    db.prepare("UPDATE orders SET payment_status = 'awaiting' WHERE public_id = ?").run(
      orderPublicId,
    )
    await enqueueOrderPlaced(platform, "evt_placed", orderPublicId)

    const handlers = createNotifyHandlers()
    const job = eventJob(db, "order.placed")
    await handlerFor(handlers, "order.placed")(job, { platform, now: NOW })
    await handlerFor(handlers, "order.placed")(job, { platform, now: NOW })
    expect(notifyCount(db, "payment_pending")).toBe(1)
    // it lists the order like the confirmation does
    const payload = JSON.parse(
      String(
        db
          .prepare("SELECT payload FROM outbox WHERE payload LIKE '%payment_pending%'")
          .pluck()
          .get(),
      ),
    )
    expect(payload.data.lines).toHaveLength(1)
    expect(payload.data.amount).toBe(payload.data.total)
    expect(payload.data.paymentMethod).toBeTruthy()
    expect(notifyCount(db, "order_placed")).toBe(0)
  })

  it("says where the codes are when the order holds a gift card", async () => {
    const { db, platform, orderPublicId } = base(getDb)
    run(db, "UPDATE order_lines SET gift_card = 1")
    await enqueueOrderPlaced(platform, "evt_placed", orderPublicId)
    const job = eventJob(db, "order.placed")
    await handlerFor(createNotifyHandlers(), "order.placed")(job, { platform, now: NOW })
    const payload = db
      .prepare("SELECT payload FROM outbox WHERE payload LIKE '%order_placed%'")
      .pluck()
      .get()
    expect(JSON.parse(String(payload)).data.giftCards).toBe(true)
  })

  it("new_order_admin: every active super admin gets one row, retry adds none", async () => {
    const { db, platform, orderPublicId } = base(getDb)
    const active = run(
      db,
      `INSERT INTO admin_users (public_id, name, email, status, created_at, updated_at)
       VALUES ('adm_active', 'Active', 'active@example.com', 'active', ?, ?)`,
      NOW,
      NOW,
    )
    const suspended = run(
      db,
      `INSERT INTO admin_users (public_id, name, email, status, created_at, updated_at)
       VALUES ('adm_off', 'Off', 'off@example.com', 'suspended', ?, ?)`,
      NOW,
      NOW,
    )
    const role = run(
      db,
      `INSERT INTO roles (public_id, code, name, is_system, created_at, updated_at)
       VALUES ('role_super', 'SuperAdmin', 'SuperAdmin', 1, ?, ?)`,
      NOW,
      NOW,
    )
    run(
      db,
      "INSERT INTO admin_role_assignments (admin_user_id, role_id, created_at) VALUES (?, ?, ?)",
      active,
      role,
      NOW,
    )
    run(
      db,
      "INSERT INTO admin_role_assignments (admin_user_id, role_id, created_at) VALUES (?, ?, ?)",
      suspended,
      role,
      NOW,
    )
    await enqueueOrderPlaced(platform, "evt_admin", orderPublicId)

    const handlers = createNotifyHandlers({ urls: { publicUrl: "https://api.example.com" } })
    const job = eventJob(db, "order.placed")
    await handlerFor(handlers, "order.placed")(job, { platform, now: NOW })
    await handlerFor(handlers, "order.placed")(job, { platform, now: NOW })
    expect(notifyCount(db, "new_order_admin")).toBe(1)
    expect(notifyCount(db, "order_placed")).toBe(1)
    const queued = db
      .prepare("SELECT payload FROM outbox WHERE payload LIKE '%new_order_admin%'")
      .pluck()
      .get()
    expect(String(queued)).toContain(`https://api.example.com/admin/orders/${orderPublicId}`)
    expect(JSON.parse(String(queued)).data.paymentMethod).toBeTruthy()
    expect(notifyRecipients(db, "new_order_admin")).toEqual(["active@example.com"])
  })
})
