import type { AppFunction } from "@openmers/app"
import type { Task } from "../lib/task"

/** Marks a task as done by whoever ticked it, or opens it again. */
const finish: AppFunction<{ key: string; done: boolean }> = async ({ key, done }, { store }) => {
  const task = await store<Task>("records.get", { type: "task", key })
  if (!task) throw new Error("Somebody deleted this task.")
  const me = await store("me")
  await store("records.update", {
    type: "task",
    key,
    data: { ...task.data, doneBy: done ? (me?.name ?? "") : null },
    ifVersion: task.version,
  })
}

export default finish
