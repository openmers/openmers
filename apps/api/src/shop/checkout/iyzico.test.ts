import { setSecret } from "@openmers/core"
import { hc } from "hono/client"
import { afterEach, describe, expect, it } from "vitest"
import { providerSecret } from "../../commerce/providerHandler"
import type { RpcApp } from "../../rpc"
import { admin, commerceHarness, HOST } from "./testHarness"

/** Payment-method admin client carrying the signed-in owner's session cookie. */
function paymentMethods(h: Awaited<ReturnType<typeof commerceHarness>>, jar: Map<string, string>) {
  const cookie = [...jar].map(([key, value]) => `${key}=${value}`).join("; ")
  return hc<RpcApp>(`http://${HOST}/rpc`, {
    fetch: (input: RequestInfo | URL, init?: RequestInit) => h.app.request(input, init),
    headers: { cookie },
  }).admin.paymentMethods
}

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

/** Creates the iyzico method and a shopper with one line; `answer` stubs the provider. */
async function iyzicoCheckout(answer: () => Response) {
  const h = await commerceHarness(closers)
  for (const name of ["apiKey", "secretKey"]) {
    await setSecret(h.platform, providerSecret("iyzico", name), "sandbox-value", h.clock.now, {
      type: "system",
    })
  }
  const owner = await admin(h)
  const created = await paymentMethods(h, owner.jar).create.$post({
    json: {
      code: "iyzico",
      name: "iyzico",
      handlerCode: "iyzico",
      handlerArgs: { mode: "sandbox" },
    },
  })
  expect(created.status).toBe(200)
  expect(await created.json()).toMatchObject({ ok: true, code: "iyzico" })
  const shopper = h.client()
  await shopper.call("shop/cart/addLine", { variant: h.variant, quantity: 1 })
  // Fake fetch: the handler must never touch the network in this test.
  const calls: string[] = []
  const realFetch = globalThis.fetch
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    calls.push(String(input))
    return answer()
  }) as typeof fetch
  closers.push(() => {
    globalThis.fetch = realFetch
  })
  const reserve = (key: string) =>
    shopper.call(
      "shop/checkout/reserve",
      { paymentMethod: "iyzico", email: "guest@example.com" },
      { "idempotency-key": key },
    )
  return { h, shopper, calls, reserve }
}

const json = (body: object) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  })

describe("iyzico payment method", () => {
  it("is created by an admin, listed at checkout and starts hosted checkout", async () => {
    const { h, shopper, calls, reserve } = await iyzicoCheckout(() =>
      json({
        status: "success",
        paymentPageUrl: "https://pay.test/session",
        token: "tok-1",
        tokenExpireTime: 1800,
      }),
    )
    const cart = await shopper.call("shop/cart/get")
    expect(cart.status).toBe(200)
    expect(cart.json.cart.paymentMethods).toContainEqual({
      code: "iyzico",
      name: "iyzico",
      fee: 0,
      online: true,
    })

    const reserved = await reserve("iyzico-start-1")
    expect(reserved.status).toBe(200)
    expect(reserved.json.next).toMatchObject({ kind: "redirect", url: "https://pay.test/session" })
    expect(calls).toHaveLength(1)
    expect(calls[0]).toContain("/payment/iyzipos/checkoutform/initialize/auth/ecom")
    // reconciliation looks the hosted session up by this token, not the reservation id
    const session = h.one<string>(
      "SELECT json_extract(snapshot, '$.providerSession') FROM checkout_reservations",
    )
    expect(JSON.parse(session)).toEqual({ reference: "tok-1", expiresAt: h.clock.now + 1_800_000 })
  })

  it("releases the hold when the provider session cannot be started", async () => {
    const { h, reserve } = await iyzicoCheckout(() =>
      json({ status: "failure", errorCode: "1000", errorMessage: "invalid signature" }),
    )
    const reserved = h.one<number>("SELECT sum(reserved) FROM stock_levels")
    for (const key of ["iyzico-fail-1", "iyzico-fail-1", "iyzico-fail-2"]) {
      expect((await reserve(key)).status).not.toBe(200)
    }
    // the replayed key reran nothing; each real attempt released its own hold
    expect(h.one<number>("SELECT count(*) FROM checkout_reservations")).toBe(2)
    expect(
      h.one<number>("SELECT count(*) FROM checkout_reservations WHERE status = 'failed'"),
    ).toBe(2)
    expect(h.one<number>("SELECT sum(reserved) FROM stock_levels")).toBe(reserved)
  })
})
