import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { enqueueStatement } from "../../outbox"
import {
  base,
  eventJob,
  handlerFor,
  NOW,
  notifyCount,
  notifyRecipients,
  one,
  run,
} from "../__testing__/notifyHarness"
import { setStaffEmails } from "../admin/staffEmails"
import { createNotifyHandlers } from "./index"

describeOnTargets("refund.failed notification", (getDb) => {
  it("tells the super admins and staff once, not the customer", async () => {
    const { db, platform, orderPublicId } = base(getDb)
    const add = (query: string, ...args: (string | number)[]) => run(db, query, ...args, NOW, NOW)
    const order = one<number>(db, "SELECT id FROM orders WHERE public_id = ?", orderPublicId)
    const admin = add(
      `INSERT INTO admin_users (public_id, name, email, status, created_at, updated_at)
       VALUES ('adm_1', 'Owner', 'owner@example.com', 'active', ?, ?)`,
    )
    const role = add(
      `INSERT INTO roles (public_id, code, name, is_system, created_at, updated_at)
       VALUES ('role_super', 'SuperAdmin', 'SuperAdmin', 1, ?, ?)`,
    )
    run(
      db,
      "INSERT INTO admin_role_assignments (admin_user_id, role_id, created_at) VALUES (?, ?, ?)",
      admin,
      role,
      NOW,
    )
    const method = one<number>(db, "SELECT id FROM payment_methods LIMIT 1")
    const payment = add(
      `INSERT INTO payments (public_id, order_id, payment_method_id, amount, currency, state,
         created_at, updated_at) VALUES ('pay_f', ?, ?, 4000, 'USD', 'settled', ?, ?)`,
      order,
      method,
    )
    add(
      `INSERT INTO refunds (public_id, payment_id, order_id, amount, currency, state, source,
         created_at, updated_at) VALUES ('ref_f', ?, ?, 1000, 'USD', 'failed', 'admin', ?, ?)`,
      payment,
      order,
    )
    const payload = { order: orderPublicId, refund: "ref_f", payment: "pay_f" }
    await platform.atomic([
      enqueueStatement(platform.db, { kind: "event", event: "refund.failed", payload }, NOW),
    ])
    const deliver = handlerFor(
      createNotifyHandlers({ urls: { publicUrl: "https://api.example.com" } }),
      "refund.failed",
    )
    const channel = one<number>(db, "SELECT channel_id FROM orders WHERE id = ?", order)
    const staff = ["Owner@example.com", "desk@example.com"]
    await setStaffEmails(platform, channel, staff, NOW, { type: "system" })
    const job = eventJob(db, "refund.failed")
    await deliver(job, { platform, now: NOW })
    await deliver(job, { platform, now: NOW })
    expect(notifyRecipients(db, "refund_failed_admin").sort()).toEqual([
      "desk@example.com",
      "owner@example.com",
    ])
    const queued = db
      .prepare("SELECT payload FROM outbox WHERE payload LIKE '%refund_failed_admin%'")
      .pluck()
      .get()
    expect(String(queued)).toContain(`https://api.example.com/admin/orders/${orderPublicId}`)
    expect(notifyCount(db, "refund_settled")).toBe(0)
  })
})
