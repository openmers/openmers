import { describeOnTargets } from "@openmers/test-utils"
import { expect, it, vi } from "vitest"
import type { PaymentHandler } from "../../payments/port/paymentHandler"
import { NOW, stockSeed as setup } from "../edit/__testing__/stockSeed"
import { cancelOrder } from "./cancelOrder"

describeOnTargets("cancelOrder with an uncaptured card payment", (getDb) => {
  const seed = async () => {
    const s = await setup(getDb)
    s.run(
      `INSERT INTO payments (public_id, order_id, payment_method_id, amount, currency, state,
         provider_reference, created_at, updated_at)
       VALUES ('pay_hold', ?, ?, 2000, 'USD', 'authorized', 'pi_1', ?, ?)`,
      s.order,
      s.payment,
      NOW,
      NOW,
    )
    const cancel = (handler: Partial<PaymentHandler>) =>
      cancelOrder(
        { ...s.ctx, now: NOW + 5 },
        {
          orderPublicId: "ord_st",
          methodOf: () => ({ handler: handler as PaymentHandler, args: {} }),
        },
      )
    const state = () => s.one("SELECT state FROM payments WHERE public_id = 'pay_hold'")
    return { s, cancel, state }
  }

  it("gives the amount back to the card once", async () => {
    const { s, cancel, state } = await seed()
    const release = vi.fn(async (..._args: unknown[]) => ({ ok: true as const }))
    expect(await cancel({ release })).toMatchObject({ cancelled: true, failedReleases: [] })
    expect(release.mock.calls[0]?.[1]).toMatchObject({ reference: "pi_1", amount: 2000 })
    expect(state()).toBe("cancelled")
    expect(s.one("SELECT payment_status FROM orders")).toBe("awaiting")
    expect(s.one("SELECT count(*) FROM audit_log WHERE action = 'payments:release'")).toBe(1)
    await expect(cancel({ release })).rejects.toMatchObject({ code: "INVALID_TRANSITION" })
    expect(release).toHaveBeenCalledTimes(1)
  })

  it("reports a refusal, stays cancelled and tries again on the next cancel", async () => {
    const { s, cancel, state } = await seed()
    const refused = await cancel({ release: async () => ({ ok: false, reason: "captured" }) })
    expect(refused).toMatchObject({
      cancelled: true,
      failedReleases: [{ paymentPublicId: "pay_hold", error: "captured" }],
    })
    expect(s.one("SELECT state FROM orders")).toBe("cancelled")
    expect(state()).toBe("authorized")
    expect((await cancel({})).failedReleases).toHaveLength(1)
    expect(await cancel({ release: async () => ({ ok: true }) })).toMatchObject({
      failedReleases: [],
    })
    expect(state()).toBe("cancelled")
  })
})
