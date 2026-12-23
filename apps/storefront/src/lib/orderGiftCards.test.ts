import { expect, it } from "vitest"
import { toGiftCardModels } from "./orderGiftCards"

it("shows the code with its worth, and why a card no longer works", () => {
  const card = { code: "ABCD-EFGH-JKMN-PQRS", last4: "PQRS", amount: 5000, currency: "USD" }
  const models = toGiftCardModels(
    [
      { ...card, status: "active" },
      { ...card, code: null, status: "redeemed" },
    ],
    "en",
  )
  expect(models).toEqual([
    { code: "ABCD-EFGH-JKMN-PQRS", note: "$50.00" },
    { code: "•••• PQRS", note: "$50.00 · Used" },
  ])
})
