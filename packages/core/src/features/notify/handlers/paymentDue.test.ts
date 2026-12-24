import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { PAYMENT_DUE_EVENT, remindDuePayments } from "../../orders/due/remindDuePayments"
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

describeOnTargets("payment_due", (getDb) => {
  it("mails an overdue order once, and nothing once it is paid", async () => {
    const { s, db, platform } = base(getDb)
    run(
      db,
      "UPDATE orders SET payment_status = 'awaiting', payment_due_at = ? WHERE id = ?",
      NOW - 1,
      s.order,
    )
    expect(await remindDuePayments(platform, NOW)).toBe(1)
    const deliver = () =>
      handlerFor(createNotifyHandlers(), PAYMENT_DUE_EVENT)(eventJob(db, PAYMENT_DUE_EVENT), {
        platform,
        now: NOW,
      })
    run(db, "UPDATE orders SET payment_status = 'paid' WHERE id = ?", s.order)
    await deliver()
    expect(notifyCount(db, "payment_due")).toBe(0)
    run(db, "UPDATE orders SET payment_status = 'awaiting' WHERE id = ?", s.order)
    await deliver()
    await deliver()
    expect(notifyCount(db, "payment_due")).toBe(1)
    expect(notifyJob(db).payload).toMatchObject({ type: "payment_due", data: { overdue: true } })
  })
})
