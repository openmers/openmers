import { expect, it } from "vitest"
import { listAdminCustomers } from "../../admin/listCustomers"
import type { CustomerAdminCtx } from "../../types"
import { DAY, insertCustomer, insertOrder, NOW, setup } from "../smart/__testing__/seed"
import { createSmartGroup } from "../smart/createSmartGroup"
import { createManualGroup } from "./createManualGroup"

async function shop() {
  const s = await setup()
  const ctx = {
    platform: s.platform,
    channel: { id: s.channelId },
    actor: { type: "admin", id: 1 },
    requestId: "req",
    now: NOW,
  } as unknown as CustomerAdminCtx & { channel: { id: number } }
  const customer = (channelId = s.channelId) => {
    const id = insertCustomer(s.conn, { createdAt: NOW - DAY })
    s.conn
      .prepare(
        "INSERT INTO customer_channels (customer_id, channel_id, created_at) VALUES (?, ?, 1)",
      )
      .run(id, channelId)
    return id
  }
  return { s, ctx, customer }
}

it("copies the members a smart group has now, of this channel only", async () => {
  const { s, ctx, customer } = await shop()
  const buyer = customer()
  insertOrder(s, { customerId: buyer })
  customer()
  const elsewhere = customer(s.otherChannelId)
  insertOrder(s, { customerId: elsewhere })
  const rule = { all: [{ field: "orders_count", op: ">=", value: 1 }] }
  const smart = await createSmartGroup(ctx, { name: "Buyers", rule })
  const input = { name: "Buyers today", affectsCommerce: true }
  const { publicId } = await createManualGroup(ctx, { ...input, membersOf: smart.publicId })
  const members = s.conn
    .prepare(
      `SELECT m.customer_id FROM customer_group_members m JOIN customer_groups g ON g.id = m.group_id
       WHERE g.public_id = ?`,
    )
    .pluck()
  expect(members.all(publicId)).toEqual([buyer])
  await expect(createManualGroup(ctx, { ...input, membersOf: publicId })).rejects.toMatchObject({
    code: "INVALID_INPUT",
  })
})

it("pages customers by what they paid, both ways", async () => {
  const { s, customer } = await shop()
  const [none, big, small] = [customer(), customer(), customer()]
  insertOrder(s, { customerId: big, gross: 9000 })
  insertOrder(s, { customerId: small, gross: 100 })
  insertOrder(s, { customerId: none, gross: 99_999, currency: "EUR" })
  insertOrder(s, { customerId: small, gross: 99_999, state: "cancelled" })
  const read = async (ascending: boolean) => {
    const paid: number[] = []
    let cursor: string | undefined
    do {
      const page = await listAdminCustomers(s.platform, {
        channelId: s.channelId,
        currency: "USD",
        sort: "spent",
        ascending,
        limit: 1,
        cursor,
      })
      paid.push(...page.items.map((item) => item.paidTotal))
      cursor = page.nextCursor ?? undefined
    } while (cursor)
    return paid
  }
  expect(await read(false)).toEqual([9000, 100, 0])
  expect(await read(true)).toEqual([0, 100, 9000])
})
