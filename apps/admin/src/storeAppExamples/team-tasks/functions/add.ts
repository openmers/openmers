import type { AppFunction } from "@openmers/app"
import type { Task } from "../lib/task"

const add: AppFunction = async (text, { store }) => {
  const what = String(text ?? "").trim()
  if (!what || what.length > 200) throw new Error("A task needs 1 to 200 characters.")
  const me = await store("me")
  const data: Task = { text: what, addedBy: me?.name ?? "", addedAt: Date.now(), doneBy: null }
  await store("records.put", { type: "task", key: crypto.randomUUID(), data })
}

export default add
