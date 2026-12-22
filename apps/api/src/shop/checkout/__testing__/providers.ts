import { createHmac } from "node:crypto"
import type { SecretRef } from "@openmers/core"
import { providerSecret } from "../../../commerce/providerHandler"

/** What a buyer, the provider's dashboard or an outage can do; amounts are minor units. */
export type ProviderState = {
  reservation: string
  opened: number
  status: "open" | "paid" | "declined"
  amount: number
  currency: string
  refunded: number
  /** Next refund call: the provider does it, refuses it, or the answer never arrives. */
  refundAnswer: "ok" | "refuse" | "timeout"
  refundCalls: number
}

export type SignedEvent = { body: string; headers: Record<string, string> }

/** An in-memory provider speaking its real HTTP dialect, so the module's own code is exercised. */
export type FakeProvider = {
  code: string
  secrets: [SecretRef, string][]
  state: ProviderState
  fetch(url: string, init: RequestInit): Response
  event(kind: "payment" | "refund"): SignedEvent
}

const newState = (): ProviderState => ({
  reservation: "",
  opened: 0,
  status: "open",
  amount: 0,
  currency: "",
  refunded: 0,
  refundAnswer: "ok",
  refundCalls: 0,
})

const hmac = (secret: string, text: string) =>
  createHmac("sha256", secret).update(text).digest("hex")
const json = (body: object, status = 200) => new Response(JSON.stringify(body), { status })

/** Applies one refund call and says how the provider answers it. */
function takeRefund(state: ProviderState, amount: number): "ok" | "refuse" {
  state.refundCalls++
  if (state.refundAnswer === "timeout") throw new Error("timeout")
  if (state.refundAnswer === "ok") state.refunded += amount
  return state.refundAnswer
}

export function fakeIyzico(): FakeProvider {
  const state = newState()
  const secret = "iyzico-test-secret"
  const decimal = (minor: number) => (minor / 100).toFixed(2)
  const minor = (value: string) => Math.round(Number(value) * 100)
  const paymentStatus = () =>
    ({ open: "INIT_THREEDS", paid: "SUCCESS", declined: "FAILURE" })[state.status]
  return {
    code: "iyzico",
    secrets: [
      [providerSecret("iyzico", "apiKey"), "iyzico-test-key"],
      [providerSecret("iyzico", "secretKey"), secret],
    ],
    state,
    fetch(url, init) {
      const body = JSON.parse(String(init.body))
      if (url.includes("/checkoutform/initialize")) {
        state.opened++
        state.reservation = body.conversationId
        state.amount = minor(body.price)
        state.currency = body.currency
        return json({
          status: "success",
          token: "tok-1",
          tokenExpireTime: 1800,
          paymentPageUrl: "https://pay.test/iyzico",
        })
      }
      if (url.endsWith("/payment/refund")) {
        return takeRefund(state, minor(body.price)) === "ok"
          ? // the same reference every time: a repeated one must not lose a refund that happened
            json({ status: "success", refundHostReference: "ref-1" })
          : json({ status: "failure", errorMessage: "refund refused" })
      }
      return json({
        status: "success",
        paymentId: "1001",
        paymentStatus: paymentStatus(),
        price: decimal(state.amount),
        refundedPrice: decimal(state.refunded),
        currency: state.currency,
        conversationId: state.reservation,
        itemTransactions: [{ paymentTransactionId: "2001" }],
      })
    },
    event(kind) {
      const type = kind === "refund" ? "REFUND" : "CHECKOUT_FORM_AUTH"
      const status = kind === "refund" ? "SUCCESS" : paymentStatus()
      const signed = `${secret}${type}1001tok-1${state.reservation}${status}`
      return {
        body: JSON.stringify({
          iyziEventType: type,
          iyziPaymentId: "1001",
          token: "tok-1",
          paymentConversationId: state.reservation,
          status,
          iyziReferenceCode: `evt-${kind}-${status}-${state.refunded}`,
        }),
        headers: { "x-iyz-signature-v3": hmac(secret, signed) },
      }
    },
  }
}

/** `id` keeps the sessions of several buyers apart. */
export function fakeStripe(now: () => number, id = "1"): FakeProvider {
  const state = newState()
  const secret = "stripe-test-signing-secret"
  const metadata = () => ({ openmers_reservation: state.reservation })
  const intent = () => ({
    id: `pi_${id}`,
    status: state.status === "paid" ? "succeeded" : "requires_payment_method",
    amount: state.amount,
    currency: state.currency,
    metadata: metadata(),
    latest_charge: state.status === "paid" ? { amount_refunded: state.refunded } : null,
  })
  return {
    code: "stripe",
    secrets: [
      [providerSecret("stripe", "secretKey"), "sk_test_fake"],
      [providerSecret("stripe", "webhookSecret"), secret],
    ],
    state,
    fetch(url, init) {
      const form = new URLSearchParams(String(init.body ?? ""))
      if (init.method === "POST" && url.endsWith("/v1/checkout/sessions")) {
        state.opened++
        state.reservation = form.get("client_reference_id") ?? ""
        state.amount = Number(form.get("line_items[0][price_data][unit_amount]"))
        state.currency = form.get("line_items[0][price_data][currency]") ?? ""
        return json({ id: `cs_${id}`, url: "https://pay.test/stripe" })
      }
      if (init.method === "POST" && url.endsWith("/v1/refunds")) {
        return takeRefund(state, Number(form.get("amount"))) === "ok"
          ? json({ id: `re_${id}_${state.refundCalls}`, status: "succeeded" })
          : json({ error: { message: "refund refused" } }, 400)
      }
      if (url.includes("/v1/payment_intents/")) return json(intent())
      return json({
        id: `cs_${id}`,
        status: state.status === "paid" ? "complete" : "open",
        metadata: metadata(),
        payment_intent: state.status === "open" ? null : intent(),
      })
    },
    event(kind) {
      const object =
        kind === "refund"
          ? { id: `ch_${id}`, payment_intent: `pi_${id}`, metadata: metadata() }
          : { id: `cs_${id}`, metadata: metadata() }
      const type = kind === "refund" ? "charge.refunded" : "checkout.session.completed"
      const body = JSON.stringify({
        id: `evt_${id}_${kind}_${state.refunded}`,
        type,
        data: { object },
      })
      const time = Math.floor(now() / 1000)
      return {
        body,
        headers: { "stripe-signature": `t=${time},v1=${hmac(secret, `${time}.${body}`)}` },
      }
    },
  }
}
