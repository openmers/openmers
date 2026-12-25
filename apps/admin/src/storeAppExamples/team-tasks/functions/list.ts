import type { AppFunction } from "@openmers/app"
import type { ListedTask, Task } from "../lib/task"

const list: AppFunction<unknown, ListedTask[]> = async (_input, { store }) => {
  const tasks = await store<Task>("records.list", { type: "task" })
  return tasks.map(({ key, data }) => ({ key, ...data })).sort((a, b) => b.addedAt - a.addedAt)
}

export default list
