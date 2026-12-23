export default async (input, { store }) => {
  const data = { spend: input.spend, points: input.points, credit: input.credit }
  for (const value of Object.values(data)) {
    if (!Number.isInteger(value) || value < 1) throw new Error("Every value must be above zero")
  }
  await store("records.put", { type: "settings", key: "rules", data })
}
