import type { AppFunction, AppRecord } from "@openmers/app"
import type { Card } from "../lib/card"

export type ListedCard = { customer: string; name: string | null; points: number }

/** Customers with a card, most points first. */
const cards: AppFunction<unknown, ListedCard[]> = async (_input, { store }) => {
  const found: AppRecord<Card>[] = []
  while (found.length < 5000) {
    const page = await store<Card>("records.list", { type: "card", after: found.at(-1)?.key })
    found.push(...page)
    if (page.length < 100) break
  }
  return found
    .map(({ key, data }) => ({ customer: key, name: data.name, points: data.points }))
    .sort((a, b) => b.points - a.points)
    .slice(0, 100)
}

export default cards
