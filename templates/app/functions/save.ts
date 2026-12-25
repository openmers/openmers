import type { AppFunction } from "@openmers/app"
import { MAX_LENGTH } from "../lib/note"

/** Only the page in the admin runs this: it is not listed under `storefront.functions`. */
const save: AppFunction = async (text, { store }) => {
  if (typeof text !== "string" || text.length > MAX_LENGTH) {
    throw new Error(`Write at most ${MAX_LENGTH} characters.`)
  }
  await store("records.put", { type: "note", key: "delivery", data: text.trim() })
}

export default save
