import type { AppEvent, AppFunction } from "@openmers/app"
import { all, type Slot } from "../lib/records"

/** A cancelled order gives its time back. */
const cancel: AppFunction<AppEvent> = async ({ data }, { store }) => {
  for (const { key, data: slot } of await all<Slot>(store, "slot")) {
    if (slot.order === data.order) await store("records.remove", { type: "slot", key })
  }
}

export default cancel
