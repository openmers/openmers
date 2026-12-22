import { createNotifyHandlers, type SmsMessage, type SmsSendResult } from "@openmers/core"
import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { jobFromRow, NOW, need, outboxRows, seedOrderPlaced } from "./helpers"

describeOnTargets("notify: order SMS", (getDb) => {
  const PHONE = { phone: "0555 111 22 33", country: "TR" }

  /** Settles an order with this delivery address and runs its `order.placed` event twice. */
  const place = async (options: {
    address?: Record<string, unknown>
    answer?: () => SmsSendResult
    off?: boolean
    provider?: boolean
  }) => {
    const seeded = await seedOrderPlaced(getDb())
    getDb()
      .prepare("UPDATE orders SET shipping_address = ?, lang = 'tr' WHERE public_id = ?")
      .run(JSON.stringify(options.address ?? PHONE), seeded.orderPublicId)
    if (options.off) {
      getDb()
        .prepare(
          `INSERT INTO notification_settings (sales_channel_id, type, channel, enabled, created_at, updated_at)
           VALUES (?, 'order_placed', 'sms', 0, ?, ?)`,
        )
        .run(seeded.channelId, NOW, NOW)
    }
    const sent: SmsMessage[] = []
    const handlers = createNotifyHandlers(
      options.provider === false
        ? {}
        : {
            smsFrom: "SHOP",
            sms: {
              send: async (message) => {
                sent.push(message)
                return options.answer?.() ?? { providerId: "job_1" }
              },
            },
          },
    )
    const ctx = { platform: seeded.s.p, now: NOW }
    const placed = need(handlers["order.placed"], "order.placed handler")
    await placed(seeded.event, ctx)
    await placed(seeded.event, ctx)
    const rows = outboxRows(getDb(), "notify.send")
      .map(jobFromRow)
      .filter((row) => row.payload.channel === "sms")
    const deliver = async () => {
      for (const row of rows) await need(handlers["notify.send"], "notify.send handler")(row, ctx)
    }
    const log = () =>
      getDb()
        .prepare(
          "SELECT status, recipient, provider_id, error FROM notification_log WHERE channel = 'sms'",
        )
        .all()
    return { sent, rows, deliver, log }
  }

  it("sends one message in the buyer's language to the number in E.164", async () => {
    const t = await place({})
    expect(t.rows).toHaveLength(1)
    await t.deliver()
    await t.deliver()
    expect(t.sent).toHaveLength(1)
    expect(t.sent[0]).toMatchObject({ to: "+905551112233", from: "SHOP" })
    expect(t.sent[0]?.text).toContain("numaralı siparişinizi aldık")
    expect(t.log()).toEqual([
      { status: "sent", recipient: "***33", provider_id: "job_1", error: null },
    ])
  })

  it("writes nothing without a provider", async () => {
    expect((await place({ provider: false })).rows).toHaveLength(0)
  })

  it("writes nothing without a usable number", async () => {
    expect((await place({ address: { country: "TR", phone: "call me" } })).rows).toHaveLength(0)
  })

  it("writes nothing when the shop turned the message off", async () => {
    expect((await place({ off: true })).rows).toHaveLength(0)
  })

  it("does not try a refused number again", async () => {
    const refused = await place({ answer: () => ({ rejected: "no such number +905551112233" }) })
    await refused.deliver()
    expect(refused.log()).toEqual([
      expect.objectContaining({ status: "failed", error: "no such number [redacted]" }),
    ])
  })

  it("retries an outage", async () => {
    let calls = 0
    const down = await place({
      answer: () => {
        calls += 1
        if (calls === 1) throw new Error("503")
        return { providerId: "job_2" }
      },
    })
    await expect(down.deliver()).rejects.toThrow("503")
    await down.deliver()
    expect(down.log()).toEqual([expect.objectContaining({ status: "sent", error: null })])
  })
})
