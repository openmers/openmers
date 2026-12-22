import { describe, expect, it } from "vitest"
import { verifyStripeWebhook } from "./webhook"

const SECRET = "test-signing-secret"
const NOW = 1_800_000_000_000
const encoder = new TextEncoder()

async function sign(body: string, secret = SECRET, time = NOW / 1000): Promise<string> {
  const algorithm = { name: "HMAC", hash: "SHA-256" }
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), algorithm, false, [
    "sign",
  ])
  const mac = await crypto.subtle.sign("HMAC", key, encoder.encode(`${time}.${body}`))
  return [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, "0")).join("")
}

const event = (type: string, object: Record<string, unknown>) =>
  JSON.stringify({ id: "evt_1", type, data: { object } })

const verify = (body: string, header: string | null) =>
  verifyStripeWebhook(
    { webhookSecret: SECRET },
    { body, headers: { get: (name) => (name === "stripe-signature" ? header : null) } },
    NOW,
  )

const OURS = { openmers_reservation: "rsv_1" }
const completed = event("checkout.session.completed", { id: "cs_1", metadata: OURS })

describe("Stripe webhook", () => {
  it("turns a signed session event into a nudge for that session", async () => {
    expect(await verify(completed, `t=${NOW / 1000},v1=${await sign(completed)}`)).toEqual({
      kind: "pending",
      eventId: "evt_1",
      reservationPublicId: "rsv_1",
      reference: "cs_1",
    })
  })

  it("points a refund at its payment intent", async () => {
    const body = event("charge.refunded", { id: "ch_1", payment_intent: "pi_1", metadata: OURS })
    expect(await verify(body, `t=${NOW / 1000},v1=${await sign(body)}`)).toMatchObject({
      reference: "pi_1",
    })
  })

  it("passes on a refund the bank rejected and ignores one that is fine", async () => {
    const refund = { id: "re_1", payment_intent: "pi_1", amount: 300, currency: "usd" }
    const send = async (type: string, status: string) => {
      const body = event(type, { ...refund, status })
      return verify(body, `t=${NOW / 1000},v1=${await sign(body)}`)
    }
    const rejected = {
      kind: "refundFailed",
      reference: "pi_1",
      providerRefundId: "re_1",
      amount: 300,
      currency: "USD",
    }
    expect(await send("refund.failed", "failed")).toEqual(rejected)
    expect(await send("refund.updated", "canceled")).toEqual(rejected)
    expect(await send("refund.updated", "succeeded")).toEqual({ kind: "ignored" })
  })

  it("accepts any matching v1 while the secret is being rolled", async () => {
    const old = await sign(completed, "previous-secret")
    const header = `t=${NOW / 1000},v1=${old},v1=${await sign(completed)}`
    expect(await verify(completed, header)).not.toBeNull()
  })

  it("rejects a missing, foreign, tampered, v0-only or stale signature", async () => {
    const t = NOW / 1000
    const good = await sign(completed)
    const stale = await sign(completed, SECRET, t - 301)
    expect(await verify(completed, null)).toBeNull()
    expect(await verify(completed, "t=abc,v1=zz")).toBeNull()
    expect(await verify(completed, `t=${t},v1=${await sign(completed, "other")}`)).toBeNull()
    expect(await verify(completed.replace("rsv_1", "rsv_2"), `t=${t},v1=${good}`)).toBeNull()
    expect(await verify(completed, `t=${t},v0=${good}`)).toBeNull()
    expect(await verify(completed, `t=${t - 301},v1=${stale}`)).toBeNull()
  })

  it("ignores other integrations' payments and unrelated event types", async () => {
    for (const body of [
      event("checkout.session.completed", { id: "cs_2", metadata: {} }),
      event("customer.created", { id: "cus_1" }),
      event("payment_intent.created", { id: "pi_1", metadata: OURS }),
    ]) {
      expect(await verify(body, `t=${NOW / 1000},v1=${await sign(body)}`)).toEqual({
        kind: "ignored",
      })
    }
  })
})
