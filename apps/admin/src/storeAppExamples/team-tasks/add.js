export default async (text, { store }) => {
  const what = String(text ?? "").trim()
  if (!what || what.length > 200) throw new Error("A task needs 1 to 200 characters.")
  const { name } = await store("me")
  await store("records.put", {
    type: "task",
    key: crypto.randomUUID(),
    data: { text: what, addedBy: name, addedAt: Date.now(), doneBy: null },
  })
}
