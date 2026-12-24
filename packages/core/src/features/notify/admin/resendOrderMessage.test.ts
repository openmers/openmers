import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import type { Platform } from "../../../platform"
import { orderHistory } from "../../orders"
import {
  base,
  enqueueOrderPlaced,
  eventJob,
  handlerFor,
  NOW,
  notifyCount,
  notifyJob,
  one,
  run,
} from "../__testing__/notifyHarness"
import { createNotifyHandlers } from "../handlers"
import { resendOrderMessage } from "./resendOrderMessage"

describeOnTargets("mails in the order's history", (getDb) => {
  it("keeps what was sent and writes it again on request", async () => {
    const { db, platform: p, orderPublicId, s } = base(getDb)
    const platform = p as Platform
    const ctx = { platform, now: NOW }
    const sent: string[] = []
    const email = {
      send: async ({ to }: { to: string }) => {
        sent.push(to)
        return { providerId: "m1" }
      },
    }
    const handlers = createNotifyHandlers({ email: email as never, from: "shop@example.com" })
    await enqueueOrderPlaced(platform, "evt_placed", orderPublicId)
    await handlerFor(handlers, "order.placed")(eventJob(db, "order.placed"), ctx)
    await handlerFor(handlers, "notify.send")(notifyJob(db), ctx)

    const [message] = (await orderHistory(platform, orderPublicId)).filter((e) => e.message)
    expect(message).toMatchObject({ kind: "message_sent", message: { channel: "email" } })
    expect(message?.message?.recipient).toContain("***@")
    expect(sent).toHaveLength(1)

    const type = message?.message?.type ?? ""
    const before = notifyCount(db, type)
    const input = { orderPublicId, messageId: message?.message?.id ?? "" }
    await resendOrderMessage(ctx, input)
    await resendOrderMessage(ctx, input)
    expect(notifyCount(db, type)).toBe(before + 2)

    await expect(resendOrderMessage(ctx, { ...input, orderPublicId: "ord_x" })).rejects.toThrow(
      "cannot be sent again",
    )
    run(
      db,
      `INSERT INTO notification_settings (sales_channel_id, type, channel, enabled, created_at,
         updated_at) VALUES (?, ?, 'email', 0, 0, 0)`,
      s.channel,
      type,
    )
    await expect(resendOrderMessage(ctx, input)).rejects.toThrow("turned off")
    run(db, "DELETE FROM notification_settings")
    run(db, "UPDATE customers SET email_bounced_at = 1")
    await expect(resendOrderMessage(ctx, input)).rejects.toThrow("came back")
    expect(one<number>(db, "SELECT count(*) FROM notification_log")).toBe(1)
  })
})
