import type { AppEvent, AppFunction } from "@openmers/app"
import type { Task } from "../lib/task"

const add: AppFunction<AppEvent> = async ({ data }, { store }) => {
  if (await store("records.get", { type: "task", key: data.order })) return
  const { order } = await store("orders.get", { id: data.order })
  const task: Task = {
    number: order.number,
    lines: order.lines.map(({ name, quantity }) => ({ name, quantity })),
    packedBy: null,
  }
  await store("records.put", { type: "task", key: order.id, data: task })
}

export default add
