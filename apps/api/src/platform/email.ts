import type { EmailModule, EmailProvider } from "@openmers/core"
import { moduleFromEnv } from "./moduleFromEnv"

export type EmailConfig = {
  email: EmailProvider
  from: string
  /** Why no mail can leave; `email` then refuses every message with it. */
  problem?: string
}

/** The store's e-mail module whose variable is set (see `moduleFromEnv`). */
// shortcut: one sender for all sales channels, per-channel sender with the admin settings screen.
export function emailFromEnv(
  modules: readonly EmailModule[],
  env: Readonly<Record<string, unknown>>,
): EmailConfig | undefined {
  const chosen = moduleFromEnv(modules, env, "OPENMERS_EMAIL_FROM", (send) => ({ send }))
  if (!chosen) return undefined
  const { provider, ...rest } = chosen
  return { email: provider, ...rest }
}

/** What the admin counts as "e-mail is set up". */
export function workingEmail(config: EmailConfig | undefined): EmailConfig | undefined {
  return config?.problem ? undefined : config
}
