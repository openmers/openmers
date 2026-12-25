import type { AppEvent, AppFunction } from "@openmers/app"

const remove: AppFunction<AppEvent> = ({ data }, { store }) =>
  store("records.remove", { type: "task", key: data.order })

export default remove
