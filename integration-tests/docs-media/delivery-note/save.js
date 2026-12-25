export default async (text, { store }) => {
  if (typeof text !== "string" || text.length > 200)
    throw new Error("Write at most 200 characters.")
  await store("records.put", { type: "note", key: "delivery", data: text.trim() })
}
