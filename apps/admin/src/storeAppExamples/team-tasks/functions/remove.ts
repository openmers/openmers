import type { AppFunction } from "@openmers/app"

const remove: AppFunction<string> = (key, { store }) =>
  store("records.remove", { type: "task", key })

export default remove
