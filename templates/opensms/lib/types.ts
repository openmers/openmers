import type { AppStore, SmsAnswer, SmsInput } from "@openmers/app"

export type ProviderId = "iletimerkezi" | "netgsm"

/** Whom advertising is checked for in İYS: consumers, or businesses. */
export type Audience = "consumer" | "business"

export type Settings = { provider: ProviderId; sender: string; audience: Audience }

export type Delivery = "waiting" | "delivered" | "failed"

/** One line of the list on the page; the number is kept without its middle. */
export type LogEntry = {
  at: number
  to: string
  kind: SmsInput["kind"] | "test"
  state: Delivery
  /** Why it failed, in the shop's language. */
  why?: string
}

/** A message whose delivery is still asked for; its key starts with the time of the next question. */
export type Waiting = { provider: ProviderId; ref: string; log: string }

export type Provider = {
  id: ProviderId
  name: string
  /** Names of its keys in app.json; all of them are needed. */
  keys: string[]
  /** Approved sender names; throws when the keys are wrong. */
  senders(store: AppStore): Promise<string[]>
  /** What is left on the account, as the provider words it. */
  balance(store: AppStore): Promise<string>
  /** Throws when it may work later, e.g. without credit. */
  send(store: AppStore, message: SmsInput, settings: Settings): Promise<SmsAnswer>
  reports(store: AppStore, refs: string[]): Promise<Map<string, Delivery>>
}
