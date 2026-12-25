import type { AppFunction } from "@openmers/app"
import { change, payOut, read, rules } from "../lib/card"

/** Turns one step of points into store credit for the signed-in customer. */
const redeem: AppFunction<unknown, { given: number }> = async (_input, { store }) => {
  const customer = await store("customer")
  if (!customer) throw new Error("Please sign in")
  // one payout at a time: an unfinished one is paid first
  await payOut(store, customer.id, await read(store, customer.id))
  const { points, credit } = await rules(store)
  const id = `redeem:${crypto.randomUUID()}`
  const card = await change(store, customer.id, (now) => {
    if (now.pending) throw new Error("Another payout is running. Please try again.")
    if (now.points < points) throw new Error("Not enough points")
    return { ...now, points: now.points - points, pending: { id, points, credit } }
  })
  await payOut(store, customer.id, card)
  return { given: credit }
}

export default redeem
