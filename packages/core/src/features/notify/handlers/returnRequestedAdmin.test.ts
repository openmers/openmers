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

describeOnTargets("return.requested notification", (getDb) => {
  it("tells the merchant about a buyer's request, not about one they recorded", async () => {
    const { db, platform, s, orderPublicId } = base(getDb)
    const admin = run(
      db,
      `INSERT INTO admin_users (public_id, name, email, status, created_at, updated_at)
       VALUES ('adm_1', 'Owner', 'owner@example.com', 'active', 1, 1)`,
    )
    const role = run(
      db,
      `INSERT INTO roles (public_id, code, name, is_system, created_at, updated_at)
       VALUES ('role_super', 'SuperAdmin', 'SuperAdmin', 1, 1, 1)`,
    )
    run(
      db,
      "INSERT INTO admin_role_assignments (admin_user_id, role_id, created_at) VALUES (?, ?, 1)",
      admin,
      role,
    )
    const deliver = handlerFor(createNotifyHandlers(), "return.requested")
    const request = async (publicId: string, noticeChannel: string) => {
      run(
        db,
        `INSERT INTO returns (public_id, order_id, lines, reason, state, kind, notice_channel, notice_at,
           created_at, updated_at) VALUES (?, ?, ?, 'Too small', 'requested', 'withdrawal', ?, 1, 1, 1)`,
        publicId,
        s.order,
        JSON.stringify([{ order_line_id: s.line, quantity: 1, restockable: true }]),
        noticeChannel,
      )
      const payload = { return: publicId, order: orderPublicId }
      await platform.atomic([
        enqueueStatement(platform.db, { kind: "event", event: "return.requested", payload }, NOW),
      ])
      await deliver(eventJob(db, "return.requested"), { platform, now: NOW })
    }
    await request("ret_admin", "email")
    expect(notifyRecipients(db, "return_requested_admin")).toEqual([])
    await request("ret_buyer", "form")
    expect(notifyRecipients(db, "return_requested_admin")).toEqual(["owner@example.com"])
    const mail = one<string>(
      db,
      "SELECT json_extract(payload, '$.data') FROM outbox WHERE payload LIKE '%return_requested_admin%'",
    )
    expect(JSON.parse(mail)).toMatchObject({ reason: "Too small", lines: [{ quantity: 1 }] })
  })
})
