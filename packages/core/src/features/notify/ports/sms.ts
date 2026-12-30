import type { Platform } from "../../../platform"

// SmsProvider port (15-bildirimler §1): a provider sends one rendered message and returns its id.
// The outbox row id is passed as the idempotency key.

export interface SmsMessage {
  /** E.164, e.g. `+905551112233`. */
  to: string
  from: string
  text: string
  idempotencyKey: string
  /** Advertising goes only to people who agreed to it, which some countries check once more. */
  kind?: "info" | "marketing"
}

/** `rejected`: the provider will never deliver to this number, so the message is not tried again. */
export type SmsSendResult = { providerId: string } | { rejected: string }

export interface SmsProvider {
  send(message: SmsMessage): Promise<SmsSendResult>
}

/** A provider that knows its sender name. */
export type SmsSender = {
  send: (message: Omit<SmsMessage, "from">) => Promise<SmsSendResult>
  /** It tells advertising apart, so campaigns may go through it. */
  marketing?: true
}

/** Who sends right now, asked for every message, as an app can take over while the shop runs. `null`: nobody. */
export type SmsSource = (context: {
  platform: Platform
  now: number
  channelId: number
}) => Promise<SmsSender | null>

/** An SMS module as listed under `sms` in `store.config.ts`; chosen like an `EmailModule`. */
export type SmsModule = {
  /** Variable holding the provider key, e.g. `OPENMERS_NETGSM_API_KEY`. */
  env: string
  /** What a usable value looks like; shown when `create` refuses one. Never the value itself. */
  expects: string
  create(value: string): SmsProvider
}
