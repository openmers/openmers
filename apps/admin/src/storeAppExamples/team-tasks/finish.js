/** Marks a task as done by whoever ticked it, or opens it again. */
export default async ({ key, done }, { store }) => {
  const task = await store("records.get", { type: "task", key })
  if (!task) throw new Error("Somebody deleted this task.")
  const { name } = await store("me")
  await store("records.update", {
    type: "task",
    key,
    data: { ...task.data, doneBy: done ? name : null },
    ifVersion: task.version,
  })
}
