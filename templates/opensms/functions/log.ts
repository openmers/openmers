import type { AppFunction, AppRecord } from "@openmers/app"
import type { LogEntry } from "../lib/types"

/** The newest messages. */
const log: AppFunction<unknown, AppRecord<LogEntry>[]> = (_input, { store }) =>
  store<LogEntry>("records.list", { type: "log", limit: 50 })

export default log
