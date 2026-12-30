import type { AppFunction } from "@openmers/app"
import { providerOf, settingsKey } from "../lib/providers"
import type { Settings } from "../lib/types"
import { say } from "../lib/words"

/** Starts sending with these settings, or stops with `null`. Only a sender name the provider approved is taken. */
const save: AppFunction<Settings | null> = async (input, { store }) => {
  if (!input) {
    await store("sms.ready", { ready: false })
    await store("records.remove", settingsKey)
    return
  }
  const provider = providerOf(input.provider)
  if (!(await provider.senders(store)).includes(input.sender)) {
    throw new Error(await say(store, "sender", { name: provider.name }))
  }
  const data: Settings = {
    provider: provider.id,
    sender: input.sender,
    audience: input.audience === "business" ? "business" : "consumer",
  }
  await store("records.put", { ...settingsKey, data })
  await store("sms.ready", { ready: true })
}

export default save
