export default async (_, { store }) => {
  const tasks = await store("records.list", { type: "task" })
  return tasks.map(({ key, data }) => ({ key, ...data })).sort((a, b) => b.addedAt - a.addedAt)
}
