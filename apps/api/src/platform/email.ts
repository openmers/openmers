import type { EmailModule, EmailProvider } from "@openmers/core"

export type EmailConfig = {
  email: EmailProvider
  from: string
  /** Why no mail can leave; `email` then refuses every message with it. */
  problem?: string
}

const FROM = "OPENMERS_EMAIL_FROM"

/**
 * Picks the store's e-mail module whose environment variable is set; `undefined` when none is, and
 * e-mail is then logged as skipped. Half a configuration, or two, must not take the shop down: every
 * mail fails with the reason (variable names only, never a value) and the outbox sends it again later.
 */
// shortcut: one sender for all sales channels, per-channel sender with the admin settings screen.
export function emailFromEnv(
  modules: readonly EmailModule[],
  env: Readonly<Record<string, unknown>>,
): EmailConfig | undefined {
  const read = (name: string) => {
    const value = env[name]
    return typeof value === "string" && value !== "" ? value : undefined
  }
  const names = modules.map((module) => module.env)
  const chosen = modules.filter((module) => read(module.env))
  const from = read(FROM)
  const [module] = chosen
  const broken = (problem: string): EmailConfig => ({
    email: {
      send: async () => {
        throw new Error(problem)
      },
    },
    from: from ?? "",
    problem,
  })
  if (chosen.length > 1) {
    return broken(`set only one of ${chosen.map((m) => m.env).join(" and ")}`)
  }
  if (!module) {
    if (!from) return undefined
    return broken(`${names.join(" or ")} must be set when ${FROM} is set`)
  }
  if (!from) return broken(`${FROM} must be set when ${module.env} is set`)
  try {
    return { email: module.create(read(module.env) ?? ""), from }
  } catch {
    // the original error may quote the value
    return broken(`${module.env} cannot be used; it needs ${module.expects}`)
  }
}

/** What the admin counts as "e-mail is set up". */
export function workingEmail(config: EmailConfig | undefined): EmailConfig | undefined {
  return config?.problem ? undefined : config
}
