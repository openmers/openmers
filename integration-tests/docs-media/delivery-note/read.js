export default async (input, { store }) => {
  const note = await store("records.get", { type: "note", key: "delivery" })
  return note?.data ?? ""
}
