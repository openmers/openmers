import type { AppFunction } from "@openmers/app"
import { payOut, read, rules } from "../lib/card"

export type Mine = {
  points: number
  /** Points turned in at once. */
  step: number
  credit: number
  spend: number
  currency: string
} | null

/** The signed-in customer's own points; null for a visitor. Finishes a payout that was cut off. */
const mine: AppFunction<unknown, Mine> = async (_input, { store }) => {
  const customer = await store("customer")
  if (!customer) return null
  const card = await payOut(store, customer.id, await read(store, customer.id))
  const { points, credit, spend } = await rules(store)
  const { currency } = await store("shop")
  return { points: Math.max(0, card.points), step: points, credit, spend, currency }
}

export default mine
