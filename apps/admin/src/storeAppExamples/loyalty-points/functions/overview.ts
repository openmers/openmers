import type { AppFunction } from "@openmers/app"
import cards, { type ListedCard } from "./cards"
import settings, { type Settings } from "./settings"

export type Overview = { rules: Settings; cards: ListedCard[] }

/** All the staff's page shows, in one answer. */
const overview: AppFunction<unknown, Overview> = async (input, tools) => {
  const [saved, found] = await Promise.all([settings(input, tools), cards(input, tools)])
  return { rules: saved, cards: found }
}

export default overview
