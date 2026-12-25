import type { AppFunction } from "@openmers/app"
import type { Task } from "../lib/task"

const pack: AppFunction<string> = async (key, { store }) => {
  const task = await store<Task>("records.get", { type: "task", key })
  if (!task) throw new Error("This order is no longer on the list.")
  const me = await store("me")
  await store("records.update", {
    type: "task",
    key,
    data: { ...task.data, packedBy: me?.name ?? null },
    ifVersion: task.version,
  })
}

export default pack
