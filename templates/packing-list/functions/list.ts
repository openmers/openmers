import type { AppFunction } from "@openmers/app"
import type { Task } from "../lib/task"

const list: AppFunction = (_input, { store }) => store<Task>("records.list", { type: "task" })

export default list
