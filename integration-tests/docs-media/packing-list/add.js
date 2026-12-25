export default async ({ data }, { store }) => {
  if (await store("records.get", { type: "task", key: data.order })) return
  const { order } = await store("orders.get", { id: data.order })
  await store("records.put", {
    type: "task",
    key: order.id,
    data: {
      number: order.number,
      lines: order.lines.map(({ name, quantity }) => ({ name, quantity })),
      packedBy: null,
    },
  })
}
