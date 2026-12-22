import { describe, expect, it } from "vitest"
import { createIyzicoPaymentHandler } from "./handler"
import type { FetchLike } from "./http"

describe("iyzico buyer data", () => {
  it("sends the buyer's own name, addresses and connection address", async () => {
    const sent: string[] = []
    const fetch: FetchLike = async (_url, init) => {
      sent.push(String(init?.body))
      return Response.json({ status: "success", paymentPageUrl: "https://pay.test" })
    }
    const ada = {
      firstName: "Ada",
      lastName: "Lovelace",
      addressLine1: "Bagdat Cad. 1",
      district: "Kadikoy",
      city: "Istanbul",
      postalCode: "34710",
      country: "TR",
      phone: "+905551112233",
    }
    const billing = { ...ada, firstName: "Grace", addressLine1: "Main St 2", city: "New York" }
    await createIyzicoPaymentHandler({ fetch }).createCheckout(
      { now: 0 },
      {
        publicId: "res_1",
        amount: 1050,
        currency: "TRY",
        email: "ada@example.com",
        shippingAddress: ada,
        billingAddress: { ...billing, country: "US" },
        clientIp: "203.0.113.7",
      },
      { apiKey: "k", secretKey: "s", callbackUrl: "https://shop.test/callback", mode: "sandbox" },
    )
    const body = JSON.parse(sent[0] ?? "")
    expect(body.shippingAddress).toEqual({
      address: "Bagdat Cad. 1, Kadikoy",
      zipCode: "34710",
      contactName: "Ada Lovelace",
      city: "Istanbul",
      country: expect.stringMatching(/^T(ü|u)rk/),
    })
    expect(body.billingAddress).toMatchObject({ contactName: "Grace Lovelace", city: "New York" })
    expect(body.buyer).toMatchObject({
      name: "Grace",
      surname: "Lovelace",
      email: "ada@example.com",
      gsmNumber: "+905551112233",
      country: "United States",
      ip: "203.0.113.7",
    })
  })
})
