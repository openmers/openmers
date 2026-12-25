import type { AppFunction } from "@openmers/app"
import { type Rules, rules } from "../lib/card"

export type Settings = Rules & { currency: string }

const settings: AppFunction<unknown, Settings> = async (_input, { store }) => ({
  ...(await rules(store)),
  currency: (await store("shop")).currency,
})

export default settings
