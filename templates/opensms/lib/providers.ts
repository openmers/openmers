import type { AppStore, SmsAnswer, SmsInput } from "@openmers/app"
import { iletimerkezi } from "./iletimerkezi"
import { netgsm } from "./netgsm"
import { masked } from "./number"
import type { LogEntry, Provider, ProviderId, Settings, Waiting } from "./types"
import { say } from "./words"

export const PROVIDERS: Provider[] = [iletimerkezi, netgsm]

const DAY = 86_400_000

export const settingsKey = { type: "settings", key: "main" }

export async function readSettings(store: AppStore): Promise<Settings | null> {
  return (await store<Settings>("records.get", settingsKey))?.data ?? null
}

export function providerOf(id: ProviderId): Provider {
  const found = PROVIDERS.find((provider) => provider.id === id)
  if (!found) throw new Error(`no provider ${id}`)
  return found
}

/** Keys come in the order of the alphabet, so the newest entry gets the smallest one. */
const newestFirst = (now: number, id: string) => `${String(9e12 - now).padStart(13, "0")}-${id}`

/** Key of a waiting message: the clock looks from this time on. */
export const nextLook = (at: number, id: string) => `${String(at).padStart(13, "0")}-${id}`

/** Sends one message once, whatever happens, and keeps a line about it for thirty days. */
export async function sendOnce(
  store: AppStore,
  message: SmsInput,
  kind: LogEntry["kind"] = message.kind,
): Promise<SmsAnswer> {
  const { id, to } = message
  const before = await store<{ ref: string }>("records.get", { type: "sent", key: id })
  if (before) return { id: before.data.ref }
  const settings = await readSettings(store)
  if (!settings) throw new Error(await say(store, "unset"))

  const answer = await providerOf(settings.provider).send(store, message, settings)
  const now = Date.now()
  const log = newestFirst(now, id)
  if ("id" in answer) {
    const data = { ref: answer.id }
    await store("records.put", { type: "sent", key: id, data, expiresAt: now + 7 * DAY })
  }
  const entry: LogEntry = {
    at: now,
    to: masked(to),
    kind,
    state: "id" in answer ? "waiting" : "failed",
    ...("refused" in answer ? { why: answer.refused } : {}),
  }
  await store("records.put", { type: "log", key: log, data: entry, expiresAt: now + 30 * DAY })
  if ("id" in answer && answer.id !== "") {
    const data: Waiting = { provider: settings.provider, ref: answer.id, log }
    const key = nextLook(now, id)
    await store("records.put", { type: "waiting", key, data, expiresAt: now + 2 * DAY })
  }
  return answer
}
