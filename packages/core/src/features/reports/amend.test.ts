import { describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import type { JobContext } from "../../jobs/types"
import { applyAmendment, cancelOrder } from "../orders"
import {
  deliver,
  NOW,
  placeOrder,
  productRow,
  type Seed,
  salesRow,
  seed,
} from "./__testing__/fixtures"

const actor = { type: "admin" as const, id: 1, permissions: new Set<string>() }

async function setup(s: Seed) {
  const { platform, orderPublicId } = await placeOrder(s, "USD", 2, 1000, 1200)
  const ctx: JobContext = { platform, now: NOW } as JobContext
  const admin = { platform, now: NOW + 1, actor, requestId: "req_amend", channelId: s.channel }
  const one = (query: string) => s.db.prepare(query).pluck().get()
  const amend = () =>
    applyAmendment(admin, {
      orderPublicId,
      expectedVersion: Number(one("SELECT updated_at FROM orders")),
      edits: [
        { kind: "quantity", lineId: String(one("SELECT public_id FROM order_lines")), quantity: 3 },
      ],
    })
  const cancel = () =>
    cancelOrder(
      { ...admin, now: NOW + 2, requestId: "req_cancel" },
      {
        orderPublicId,
        methodOf: () => ({
          handler: {
            code: "fake",
            kind: "hosted" as const,
            async refund() {
              return { ok: true as const, providerRefundId: "re_1" }
            },
          } as never,
          args: {},
        }),
      },
    )
  return { ctx, amend, cancel }
}

const totals = (s: Seed) => [salesRow(s, "USD")?.gross ?? 0, productRow(s, "USD")?.quantity ?? 0]

// the fixture line carries no tax row, so the amendment prices the extra unit at net
const orderGross = (s: Seed) => s.db.prepare("SELECT total_gross FROM orders").pluck().get()

describeOnTargets("reports after an amendment", (getDb) => {
  it("follows an amendment booked after order.placed, then its cancel", async () => {
    const s = seed(getDb())
    const { ctx, amend, cancel } = await setup(s)
    await deliver(s, ctx, "order.placed")
    expect((await amend()).applied).toBe(true)
    await deliver(s, ctx, "order.amended", 2)
    expect(totals(s)).toEqual([orderGross(s), 3])

    await cancel()
    await deliver(s, ctx, "order.cancelled", 2)
    expect(totals(s)).toEqual([0, 0])
  })

  it("does not double count a still-pending order.placed or an early cancel", async () => {
    const s = seed(getDb())
    const { ctx, amend, cancel } = await setup(s)
    await amend()
    await cancel()
    // cancel is consumed before the amendment, the placed event last
    await deliver(s, ctx, "order.cancelled")
    await deliver(s, ctx, "order.amended")
    await deliver(s, ctx, "order.placed")
    expect(totals(s)).toEqual([0, 0])
  })

  it("does not double count when order.placed is consumed after the amendment", async () => {
    const s = seed(getDb())
    const { ctx, amend } = await setup(s)
    await amend()
    await deliver(s, ctx, "order.amended")
    await deliver(s, ctx, "order.placed", 2)
    expect(totals(s)).toEqual([orderGross(s), 3])
  })
})
