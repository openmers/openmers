import type { AppFunction } from "@openmers/app"
import type { Look } from "../lib/look"

/** How the button looks; nothing saved yet means the shop's own colours and words. */
const look: AppFunction<unknown, Look> = async (_input, { store }) => {
  const saved = await store<Look>("records.get", { type: "settings", key: "look" })
  return saved?.data ?? { text: "", style: "filled", color: null }
}

export default look
