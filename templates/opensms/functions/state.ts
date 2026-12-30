import type { AppFunction, AppRecord } from "@openmers/app"
import { PROVIDERS, readSettings } from "../lib/providers"
import type { LogEntry, ProviderId, Settings } from "../lib/types"

export type Account = {
  id: ProviderId
  name: string
  /** Every key it needs is saved. */
  hasKeys: boolean
  senders: string[]
  balance: string | null
  /** What the provider said when it was asked. */
  problem: string | null
}

export type State = {
  lang: string
  settings: Settings | null
  accounts: Account[]
  log: AppRecord<LogEntry>[]
}

/** Everything the page shows; the providers with keys are asked now. */
const state: AppFunction<unknown, State> = async (_input, { store }) => {
  const saved = (await store("services")).filter(({ ready }) => ready).map(({ key }) => key)
  const accounts = PROVIDERS.map(async (provider): Promise<Account> => {
    const { id, name } = provider
    const none = { id, name, senders: [], balance: null, problem: null }
    if (!provider.keys.every((key) => saved.includes(key))) return { ...none, hasKeys: false }
    try {
      const [senders, balance] = await Promise.all([
        provider.senders(store),
        // sending works without it
        provider.balance(store).catch(() => null),
      ])
      return { ...none, hasKeys: true, senders, balance }
    } catch (error) {
      return { ...none, hasKeys: true, problem: (error as Error).message }
    }
  })
  return {
    lang: (await store("shop")).lang,
    settings: await readSettings(store),
    accounts: await Promise.all(accounts),
    log: await store<LogEntry>("records.list", { type: "log", limit: 50 }),
  }
}

export default state
