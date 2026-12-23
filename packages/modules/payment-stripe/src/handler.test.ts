import { describe, expect, it } from "vitest"
import { createStripePaymentHandler } from "./handler"

const NOW = 1_800_000_000_000
const ARGS = {
  mode: "sandbox",
  secretKey: "sk_test_fake",
  webhookSecret: "test-signing-secret",
  publicUrl: "https://shop.test/",
}
const PAYMENT = { publicId: "pay_1", reference: "pi_1", amount: 1050, currency: "TRY" }
const KEY = { idempotencyKey: "key-1" }

type Call = { url: string; method?: string; headers: Record<string, string>; body: string }

function stripe(answer: unknown, status = 200) {
  const calls: Call[] = []
  const handler = createStripePaymentHandler({
    fetch: async (url, init = {}) => {
      calls.push({
        url,
        method: init.method,
        headers: init.headers as Record<string, string>,
        body: decodeURIComponent(String(init.body ?? "")),
      })
      return new Response(JSON.stringify(answer), { status })
    },
  })
  const { fetchStatus, capture, refund } = handler
  if (!fetchStatus || !capture || !refund) throw new Error("handler is incomplete")
  return { handler, fetchStatus, capture, refund, calls }
}

const intent = (over: object = {}) => ({
  id: "pi_1",
  status: "succeeded",
  amount: 1050,
  currency: "try",
  metadata: { openmers_reservation: "rsv_1" },
  latest_charge: { amount_refunded: 0 },
  ...over,
})
const session = (over: object = {}) => ({
  id: "cs_1",
  status: "complete",
  metadata: { openmers_reservation: "rsv_1" },
  payment_intent: intent(),
  ...over,
})

describe("Stripe checkout", () => {
  const target = { publicId: "rsv_1", amount: 1050, currency: "TRY", email: "a@example.com" }

  it("sends the buyer back to the shop they came from", async () => {
    const { handler, calls } = stripe({ id: "cs_1", url: "https://pay.test/cs_1" })
    await handler.createCheckout({ now: NOW }, { ...target, shopUrl: "https://brand.test" }, ARGS)
    const body = decodeURIComponent(calls[0]?.body ?? "")
    expect(body).toContain("success_url=https://brand.test/checkout/return?reservation=rsv_1")
    expect(body).toContain("cancel_url=https://brand.test/checkout")
  })

  it("opens a hosted page for exactly the reserved amount", async () => {
    const { handler, calls } = stripe({ id: "cs_1", url: "https://pay.test/cs_1" })
    expect(await handler.createCheckout({ now: NOW }, target, ARGS)).toEqual({
      redirectUrl: "https://pay.test/cs_1",
      session: { reference: "cs_1", expiresAt: NOW + 35 * 60_000 },
    })
    const [call] = calls
    expect(call?.headers).toMatchObject({
      authorization: "Bearer sk_test_fake",
      "idempotency-key": "checkout:rsv_1",
    })
    for (const part of [
      "line_items[0][price_data][unit_amount]=1050",
      "line_items[0][price_data][currency]=try",
      "metadata[openmers_reservation]=rsv_1",
      "payment_intent_data[metadata][openmers_reservation]=rsv_1",
      "payment_intent_data[capture_method]=automatic",
      "adaptive_pricing[enabled]=false",
      "customer_email=a@example.com",
      "success_url=https://shop.test/checkout/return?reservation=rsv_1",
    ]) {
      expect(call?.body).toContain(part)
    }
  })

  it("never uses a live key on a sandbox method, or the reverse", async () => {
    const { handler, calls } = stripe({})
    const start = (args: object) => handler.createCheckout({ now: NOW }, target, args as never)
    await expect(start({ ...ARGS, secretKey: "sk_live_fake" })).rejects.toThrow("mode")
    await expect(start({ ...ARGS, mode: "live" })).rejects.toThrow("mode")
    expect(calls).toHaveLength(0)
  })
})

describe("Stripe status", () => {
  it.each([
    ["paid", session(), { kind: "paid", amount: 1050, currency: "TRY", captured: true }],
    [
      "authorized only",
      session({ payment_intent: intent({ status: "requires_capture" }) }),
      { kind: "paid", captured: false },
    ],
    [
      "declined card on an open page",
      session({ status: "open", payment_intent: intent({ status: "requires_payment_method" }) }),
      { kind: "pending" },
    ],
    [
      "bank debit still processing",
      session({ payment_intent: intent({ status: "processing" }) }),
      { kind: "pending" },
    ],
    [
      "bank debit that failed",
      session({ payment_intent: intent({ status: "requires_payment_method" }) }),
      { kind: "release" },
    ],
    ["expired page", session({ status: "expired", payment_intent: null }), { kind: "release" }],
    [
      "refunded",
      session({ payment_intent: intent({ latest_charge: { amount_refunded: 300 } }) }),
      { kind: "refundSync", reference: "pi_1", refundedAmount: 300, currency: "TRY" },
    ],
    [
      "refunded, one refund rejected later",
      session({
        payment_intent: intent({
          latest_charge: {
            amount_refunded: 500,
            refunds: {
              has_more: false,
              data: [
                { amount: 300, status: "succeeded" },
                { amount: 200, status: "failed" },
              ],
            },
          },
        }),
      }),
      { kind: "refundSync", refundedAmount: 300 },
    ],
  ])("reads a session: %s", async (_name, answer, expected) => {
    const { fetchStatus } = stripe(answer)
    expect(await fetchStatus({ now: NOW }, "cs_1", ARGS)).toMatchObject(expected)
  })

  it("looks a payment intent up by its own path", async () => {
    const { fetchStatus, calls } = stripe(intent())
    expect(await fetchStatus({ now: NOW }, "pi_1", ARGS)).toMatchObject({
      kind: "paid",
      reservationPublicId: "rsv_1",
    })
    expect(calls[0]?.url).toBe(
      "https://api.stripe.com/v1/payment_intents/pi_1?expand%5B0%5D=latest_charge.refunds",
    )
  })
})

describe("Stripe refund and capture", () => {
  it("refunds the payment intent under the caller's idempotency key", async () => {
    const { refund, calls } = stripe({ id: "re_1", status: "succeeded" })
    expect(await refund({ now: NOW }, PAYMENT, 300, ARGS, KEY)).toEqual({
      ok: true,
      providerRefundId: "re_1",
    })
    expect(calls[0]?.body).toBe("payment_intent=pi_1&amount=300")
    expect(calls[0]?.headers["idempotency-key"]).toBe("key-1")
  })

  it("reports a refusal as failed", async () => {
    const refused = stripe({ error: { code: "charge_already_refunded", message: "no" } }, 400)
    expect(await refused.refund({ now: NOW }, PAYMENT, 300, ARGS, KEY)).toMatchObject({ ok: false })
    const failed = stripe({ id: "re_1", status: "failed" })
    expect(await failed.refund({ now: NOW }, PAYMENT, 300, ARGS, KEY)).toMatchObject({ ok: false })
  })

  it.each([500, 409])("throws on http %i, because the money may have moved", async (status) => {
    const { refund } = stripe({ error: { message: "later" } }, status)
    await expect(refund({ now: NOW }, PAYMENT, 300, ARGS, KEY)).rejects.toThrow(String(status))
  })

  it("captures an authorized payment", async () => {
    const { capture, calls } = stripe(intent())
    expect(await capture({ now: NOW }, PAYMENT, 1050, ARGS, KEY)).toEqual({ ok: true })
    expect(calls[0]?.url).toContain("/v1/payment_intents/pi_1/capture")
    expect(calls[0]?.body).toBe("amount_to_capture=1050")
  })

  it("releases an authorized payment, also when it was released before", async () => {
    const { handler, calls } = stripe(intent({ status: "canceled" }))
    expect(await handler.release?.({ now: NOW }, PAYMENT, ARGS, KEY)).toEqual({ ok: true })
    expect(calls[0]).toMatchObject({ method: "POST" })
    expect(calls[0]?.url).toContain("/v1/payment_intents/pi_1/cancel")

    const answers = (status: string) =>
      createStripePaymentHandler({
        fetch: async (_url, init = {}) =>
          init.method === "POST"
            ? new Response(JSON.stringify({ error: { message: "no" } }), { status: 400 })
            : new Response(JSON.stringify(intent({ status })), { status: 200 }),
      }).release?.({ now: NOW }, PAYMENT, ARGS, KEY)
    expect(await answers("canceled")).toEqual({ ok: true })
    expect(await answers("succeeded")).toMatchObject({ ok: false })
  })
})
