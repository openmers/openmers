export default async (key, { store }) => {
  const task = await store("records.get", { type: "task", key })
  if (!task) throw new Error("This order is no longer on the list.")
  const { name } = await store("me")
  await store("records.update", {
    type: "task",
    key,
    data: { ...task.data, packedBy: name },
    ifVersion: task.version,
  })
}
