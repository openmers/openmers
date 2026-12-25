import type { AppFunction } from "@openmers/app"

/** The note, or nothing. Visitors run this too. */
const read: AppFunction<unknown, string> = async (_input, { store }) => {
  const note = await store<string>("records.get", { type: "note", key: "delivery" })
  return note?.data ?? ""
}

export default read
