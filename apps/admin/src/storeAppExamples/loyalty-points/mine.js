import { payOut, read, rules } from "./card.js"

/** The signed-in customer's own points; null for a visitor. Finishes a payout that was cut off. */
export default async (_input, { store }) => {
  const customer = await store("customer")
  if (!customer) return null
  const card = await payOut(store, customer.id, await read(store, customer.id))
  const { points, credit, spend } = await rules(store)
  const { currency } = await store("shop")
  return { points: Math.max(0, card.points), step: points, credit, spend, currency }
}
