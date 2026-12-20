import { describe, expect, it } from "vitest"
import { createIyzicoPaymentHandler } from "./handler"

const ARGS = {
  apiKey: "fake-api-key",
  secretKey: "fake-secret-key",
  callbackUrl: "https://shop.test/callback",
  mode: "sandbox" as const,
}

function answering(body: unknown) {
  return createIyzicoPaymentHandler({
    fetch: async () => new Response(JSON.stringify(body), { status: 200 }),
  })
}

describe("iyzico checkout session", () => {
  it("returns the form token and its expiry as the provider session", async () => {
    const handler = answering({
      status: "success",
      token: "tok-uuid-1",
      tokenExpireTime: 1800,
      paymentPageUrl: "https://pay.test/cf/1",
    })
    const target = { publicId: "res_1", amount: 1050, currency: "TRY" }
    expect(await handler.createCheckout({ now: 5_000 }, target, ARGS)).toEqual({
      redirectUrl: "https://pay.test/cf/1",
      session: { reference: "tok-uuid-1", expiresAt: 5_000 + 1_800_000 },
    })
  })

  it("leaves the expiry out when iyzico does not report it", async () => {
    const handler = answering({ status: "success", token: "tok-uuid-2" })
    const target = { publicId: "res_1", amount: 1050, currency: "TRY" }
    expect(await handler.createCheckout({ now: 5_000 }, target, ARGS)).toMatchObject({
      pending: true,
      session: { reference: "tok-uuid-2" },
    })
  })
})
