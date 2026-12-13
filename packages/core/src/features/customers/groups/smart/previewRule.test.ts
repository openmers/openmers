import { customers } from "@openmers/db"
import { sql } from "drizzle-orm"
import { describe, expect, it } from "vitest"
import { CustomerError } from "../../types"
import { DAY, insertCustomer, insertOrder, NOW, type Setup, setup } from "./__testing__/seed"
import { PREVIEW_SAMPLE_SIZE, previewRule } from "./previewRule"

function link(s: Setup, customerId: number, channelId: number): void {
  s.conn
    .prepare("INSERT INTO customer_channels (customer_id, channel_id, created_at) VALUES (?, ?, ?)")
    .run(customerId, channelId, NOW)
}

const rule = { all: [{ field: "orders_count", op: ">=", value: 1 }] }

describe("previewRule", () => {
  it("counts and samples only matching customers linked to the channel", async () => {
    const s = await setup()
    const buyer = insertCustomer(s.conn)
    link(s, buyer, s.channelId)
    insertOrder(s, { customerId: buyer })
    link(s, insertCustomer(s.conn), s.channelId)
    // Orders in this channel but no channel link: invisible to the channel admin.
    insertOrder(s, { customerId: insertCustomer(s.conn) })
    const elsewhere = insertCustomer(s.conn)
    link(s, elsewhere, s.otherChannelId)
    insertOrder(s, { customerId: elsewhere, channelId: s.otherChannelId })

    const result = await previewRule(s.platform, { rule, channelId: s.channelId, now: NOW })
    expect(result.count).toBe(1)
    expect(result.sample.map((c) => c.publicId)).toHaveLength(1)
  })

  it("applies the record policy condition and caps the sample", async () => {
    const s = await setup()
    const ids: number[] = []
    for (let n = 0; n < PREVIEW_SAMPLE_SIZE + 2; n++) {
      const id = insertCustomer(s.conn, { createdAt: NOW - n * DAY })
      link(s, id, s.channelId)
      insertOrder(s, { customerId: id })
      ids.push(id)
    }
    const all = await previewRule(s.platform, { rule, channelId: s.channelId, now: NOW })
    expect(all.count).toBe(PREVIEW_SAMPLE_SIZE + 2)
    expect(all.sample).toHaveLength(PREVIEW_SAMPLE_SIZE)

    const scoped = await previewRule(s.platform, {
      rule,
      channelId: s.channelId,
      now: NOW,
      scoped: sql`${customers.id} = ${ids[0]}`,
    })
    expect(scoped.count).toBe(1)
  })

  it("rejects an invalid rule", async () => {
    const s = await setup()
    await expect(
      previewRule(s.platform, {
        rule: { all: [{ field: "nope" }] },
        channelId: s.channelId,
        now: NOW,
      }),
    ).rejects.toBeInstanceOf(CustomerError)
  })
})
