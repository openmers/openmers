import type { SmsModule, SmsProvider } from "@openmers/core"
import { moduleFromEnv } from "./moduleFromEnv"

/** Named as `createNotifyHandlers` takes them. */
export type SmsConfig = { sms: SmsProvider; smsFrom: string; problem?: string }

/** The store's SMS module whose variable is set (see `moduleFromEnv`). */
export function smsFromEnv(
  modules: readonly SmsModule[],
  env: Readonly<Record<string, unknown>>,
): SmsConfig | undefined {
  const chosen = moduleFromEnv(modules, env, "OPENMERS_SMS_FROM", (send) => ({ send }))
  return (
    chosen && {
      sms: chosen.provider,
      smsFrom: chosen.from,
      ...(chosen.problem ? { problem: chosen.problem } : {}),
    }
  )
}

/** What the admin counts as "SMS is set up". */
export const smsWorks = (config: SmsConfig | undefined): boolean =>
  config !== undefined && !config.problem
