import { all } from "./times.js"

/** A cancelled order gives its time back. */
export default async ({ data }, { store }) => {
  for (const { key, data: slot } of await all(store, "slot")) {
    if (slot.order === data.order) await store("records.remove", { type: "slot", key })
  }
}
