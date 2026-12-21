import {
  addLine,
  confirmBankTransfer,
  createGiftCard,
  createReservation,
  getBalance,
  listPendingTransfers,
  type PaymentMethod,
  redeemGiftCard,
} from "@openmers/core"
import { createAdminUser, describeOnTargets } from "@openmers/test-utils"
import { expect, it } from "vitest"
import { NOW } from "../catalog/helpers"
import { prepareCheckout } from "../checkout/helpers"
import { seedSettle } from "../checkout/settleHelpers"

const transfer = { handler: { kind: "manual" } } as Pick<PaymentMethod, "handler">

describeOnTargets("bank transfer confirm with store credit", (getDb) => {
  async function reserveWithCredit(credit: (gross: number) => number) {
    const conn = getDb()
    const s = await seedSettle(conn, { a: 5, b: 0 })
    await createAdminUser(conn, {
      id: 1,
      publicId: "adm_test0001",
      name: "Admin",
      email: "admin@example.com",
      now: NOW,
    })
    const cart = s.cart([])
    conn.prepare("UPDATE carts SET customer_id = ? WHERE public_id = ?").run(s.customerId, cart)
    await addLine(
      { platform: s.p, now: NOW },
      { cartPublicId: cart, variantPublicId: s.variants.a, quantity: 1 },
    )
    const input = await prepareCheckout(s.p, s.ctx.channel, cart, s.paymentMethodId)
    const gross = input.totals.gross
    const amount = credit(gross)
    const actor = { type: "admin" as const, id: 1, permissions: new Set<string>() }
    const card = await createGiftCard(s.p, {
      amount,
      currency: "USD",
      channelId: s.ctx.channel.id,
      actor,
      now: NOW,
    })
    await redeemGiftCard(s.p, {
      customerId: s.customerId,
      code: card.code,
      channelId: s.ctx.channel.id,
      now: NOW,
    })
    const { publicId } = await createReservation(
      { platform: s.p, now: NOW },
      { ...input, storeCredit: { customerId: s.customerId, amount } },
    )
    const ctx = {
      platform: s.p,
      now: NOW,
      actor,
      requestId: "req_test",
      channelId: s.ctx.channel.id,
    }
    const pending = () =>
      listPendingTransfers(s.p, { channelId: s.ctx.channel.id, methodIds: [s.paymentMethodId] })
    const confirm = () =>
      confirmBankTransfer(ctx, { reservationPublicId: publicId, methodOf: () => transfer })
    return { s, publicId, gross, credit: amount, pending, confirm }
  }

  it("settles the amount due after credit and lists it as the expected transfer", async () => {
    const t = await reserveWithCredit((gross) => Math.ceil(gross * 0.4))
    const due = t.gross - t.credit
    expect(await t.pending()).toMatchObject([{ id: t.publicId, amount: due, orderId: null }])

    const result = await t.confirm()
    expect(result.created).toBe(true)
    expect(t.s.rows("orders")).toBe(1)
    expect(getDb().prepare("SELECT amount, state FROM payments").all()).toEqual([
      { amount: due, state: "settled" },
    ])
    expect(await getBalance(t.s.p, t.s.customerId, "USD")).toBe(0)
    // a second confirm returns the same order and writes nothing
    expect(await t.confirm()).toEqual({ ...result, created: false })
    expect(t.s.rows("payments")).toBe(1)
  })

  it("places a fully credit-covered transfer without a payment row", async () => {
    const t = await reserveWithCredit((gross) => gross)
    expect(await t.pending()).toMatchObject([{ id: t.publicId, amount: 0 }])

    const result = await t.confirm()
    expect(result.created).toBe(true)
    expect(t.s.rows("orders")).toBe(1)
    expect(t.s.rows("payments")).toBe(0)
  })
})
