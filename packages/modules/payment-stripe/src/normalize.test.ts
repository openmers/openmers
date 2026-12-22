import { expect, it } from "vitest"
import { normalizeIntent, normalizeSession } from "./normalize"

const intent = {
  id: "pi_1",
  status: "canceled",
  amount: 1000,
  currency: "usd",
  metadata: { openmers_reservation: "rsv_1" },
  latest_charge: null,
} as unknown as Parameters<typeof normalizeIntent>[0]

const session = (payment_intent: unknown) =>
  ({
    id: "cs_1",
    status: "complete",
    metadata: { openmers_reservation: "rsv_1" },
    payment_intent,
  }) as unknown as Parameters<typeof normalizeSession>[0]

it("gives the stock back when the payment was canceled at the provider", () => {
  const release = { kind: "release", reservationPublicId: "rsv_1", reference: "pi_1" }
  expect(normalizeIntent(intent)).toMatchObject(release)
  expect(normalizeSession(session(intent))).toMatchObject(release)
})

it("refuses to guess when the payment intent came back as an id only", () => {
  expect(() => normalizeSession(session("pi_1"))).toThrow("not expanded")
})
