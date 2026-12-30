import type { AppFunction } from "@openmers/app"
import { providerOf, readSettings } from "../lib/providers"
import { say } from "../lib/words"

/** Daily: the keys still work and the sender name is still approved. */
const check: AppFunction = async (_input, { store }) => {
  const settings = await readSettings(store)
  if (!settings) return
  const provider = providerOf(settings.provider)
  if (!(await provider.senders(store)).includes(settings.sender)) {
    throw new Error(await say(store, "sender", { name: provider.name }))
  }
}

export default check
