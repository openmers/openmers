import { expect, it } from "vitest"
import { offerAmounts, promotionAmounts } from "./amounts"

const times30 = (amount: number) => amount * 30

it("converts only the amounts a sales tool uses", () => {
  const tiers = [
    { at: 5000, reward: "shipping", amount: 1000 },
    { at: 9000, reward: "amount", amount: 500 },
  ]
  expect(offerAmounts({ basis: "amount", tiers }, times30).tiers).toEqual([
    { at: 150_000, reward: "shipping", amount: 1000 },
    { at: 270_000, reward: "amount", amount: 15_000 },
  ])
  // two pieces stay two pieces
  expect(
    offerAmounts({ basis: "quantity", tiers: [{ at: 2, reward: "shipping" }] }, times30),
  ).toEqual({ basis: "quantity", tiers: [{ at: 2, reward: "shipping" }] })
  expect(offerAmounts({ text: "Sale" }, times30)).toEqual({ text: "Sale" })
})

it("converts the steps of a quantity price", () => {
  const args = {
    per: "product",
    tiers: [
      { quantity: 2, bp: 1000 },
      { quantity: 3, price: 2500 },
    ],
  }
  expect(promotionAmounts([{ code: "tieredPrice", args }], times30)[0]?.args.tiers).toEqual([
    { quantity: 2, bp: 1000 },
    { quantity: 3, price: 75_000 },
  ])
})
