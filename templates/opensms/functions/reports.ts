import type { AppFunction } from "@openmers/app"
import { nextLook, PROVIDERS } from "../lib/providers"
import type { LogEntry, Waiting } from "../lib/types"

const HOUR = 3_600_000
/** Each message takes a few calls, and one run may make two hundred. */
const AT_ONCE = 25

/** Asks how the messages sent lately ended. One that still waits is asked about again in an hour, for two days. */
const reports: AppFunction = async (_input, { store }) => {
  const now = Date.now()
  const waiting = await store<Waiting>("records.list", { type: "waiting", limit: AT_ONCE })
  const due = waiting.filter(({ key }) => Number(key.slice(0, 13)) <= now)
  for (const provider of PROVIDERS) {
    const mine = due.filter(({ data }) => data.provider === provider.id)
    if (mine.length === 0) continue
    const found = await provider.reports(
      store,
      mine.map(({ data }) => data.ref),
    )
    for (const { key, data, expiresAt } of mine) {
      const state = found.get(data.ref) ?? "waiting"
      if (state === "waiting") {
        const later = nextLook(now + HOUR, key.slice(14))
        await store("records.put", { type: "waiting", key: later, data, expiresAt })
      } else {
        const entry = await store<LogEntry>("records.get", { type: "log", key: data.log })
        if (entry) {
          const { expiresAt } = entry
          const changed = { ...entry.data, state }
          await store("records.put", { type: "log", key: data.log, data: changed, expiresAt })
        }
      }
      await store("records.remove", { type: "waiting", key })
    }
  }
}

export default reports
