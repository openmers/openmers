import { describe, expect, it } from "vitest"
import {
  addLine,
  CheckoutError,
  createGiftCard,
  createReservation,
  getBalance,
  redeemGiftCard,
  type SettleResult,
} from "../../../packages/core/src"
import { sqlitePlatform } from "../../../packages/core/src/features/__testing__/sqlitePlatform"
import {
  createAdminUser,
  expectExactlyOneWinner,
  openTestDb,
} from "../../../packages/test-utils/src"
import { NOW } from "../../core/__tests__/catalog/helpers"
import { prepareCheckout } from "../../core/__tests__/checkout/helpers"
import { seedSettle } from "../../core/__tests__/checkout/settleHelpers"
import { count } from "../../core/__tests__/stock/helpers"

// A gift card's value lands in the store credit ledger; two checkouts settled on two connections
// each apply 60% of it. Only one may spend it: the order insert is guarded by the ledger balance.
const winnerOnly = (r: SettleResult) => {
  if (!r.created) throw new CheckoutError("CONFLICT", "lost the settlement")
  return r
}

describe("[sqlite] gift card balance race", () => {
  it("two settlements spending one gift card's credit: one order, balance never negative", async () => {
    const file = openTestDb({ file: true })
    try {
      const conn = file.connect()
      const s = await seedSettle(conn, { a: 5, b: 0 })
      await createAdminUser(conn, {
        id: 1,
        publicId: "adm_race0001",
        name: "Admin",
        email: "admin@example.com",
        now: NOW,
      })
      const carts = [s.cart([]), s.cart([])]
      const inputs = []
      for (const cart of carts) {
        conn.prepare("UPDATE carts SET customer_id = ? WHERE public_id = ?").run(s.customerId, cart)
        await addLine(
          { platform: s.p, now: NOW },
          { cartPublicId: cart, variantPublicId: s.variants.a, quantity: 1 },
        )
        inputs.push(await prepareCheckout(s.p, s.ctx.channel, cart, s.paymentMethodId))
      }
      const gross = inputs[0]?.totals.gross ?? 0
      const credit = Math.ceil(gross * 0.6)

      const { code } = await createGiftCard(s.p, {
        amount: gross,
        currency: "USD",
        channelId: s.ctx.channel.id,
        actor: { type: "admin", id: 1, permissions: new Set<string>() },
        now: NOW,
      })
      await redeemGiftCard(s.p, {
        customerId: s.customerId,
        code,
        channelId: s.ctx.channel.id,
        now: NOW,
      })
      expect(await getBalance(s.p, s.customerId, "USD")).toBe(gross)

      const reservations = []
      for (const input of inputs) {
        const previous = reservations[0]
        if (previous) {
          // Open reservations now hold credit; expire the first so the second can also reserve the same balance.
          conn
            .prepare("UPDATE checkout_reservations SET status = 'expired' WHERE public_id = ?")
            .run(previous.publicId)
        }
        reservations.push(
          await createReservation(
            { platform: s.p, now: NOW },
            { ...input, storeCredit: { customerId: s.customerId, amount: credit } },
          ),
        )
      }
      const first = reservations[0]
      if (first) {
        conn
          .prepare("UPDATE checkout_reservations SET status = 'active' WHERE public_id = ?")
          .run(first.publicId)
      }
      const [x, y] = [sqlitePlatform(file.connect()), sqlitePlatform(file.connect())]
      const results = await Promise.allSettled(
        reservations.map((r, i) =>
          s.settle(s.paid(r.publicId, gross - credit), i === 0 ? x : y).then(winnerOnly),
        ),
      )
      expectExactlyOneWinner(results, "PAYMENT_MISMATCH")

      const check = file.connect()
      expect(await getBalance(sqlitePlatform(check), s.customerId, "USD")).toBe(gross - credit)
      expect(count(check, "orders")).toBe(1)
      expect(count(check, "store_credit_entries WHERE amount < 0")).toBe(1)
    } finally {
      file.close()
    }
  })
})
