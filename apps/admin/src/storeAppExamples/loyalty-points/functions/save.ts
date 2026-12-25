import type { AppFunction } from "@openmers/app"
import type { Rules } from "../lib/card"

const save: AppFunction<Rules> = async ({ spend, points, credit }, { store }) => {
  const data: Rules = { spend, points, credit }
  for (const value of Object.values(data)) {
    if (!Number.isInteger(value) || value < 1) throw new Error("Every value must be above zero")
  }
  await store("records.put", { type: "settings", key: "rules", data })
}

export default save
