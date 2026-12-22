import type { EmailModule, EmailProvider } from "@openmers/core"

export type EmailConfig = { email: EmailProvider; from: string }

const FROM = "OPENMERS_EMAIL_FROM"

/**
 * Picks the store's e-mail module whose environment variable is set; `undefined` when none is, and
 * e-mail is then logged as skipped. Half a configuration, or two, is a startup error: `fail` builds
 * it, and it names variables only, never a value.
 */
// shortcut: one sender for all sales channels, per-channel sender with the admin settings screen.
export function emailFromEnv(
  modules: readonly EmailModule[],
  env: Readonly<Record<string, unknown>>,
  fail: (message: string) => Error,
): EmailConfig | undefined {
  const read = (name: string) => {
    const value = env[name]
    return typeof value === "string" && value !== "" ? value : undefined
  }
  const names = modules.map((module) => module.env)
  const chosen = modules.filter((module) => read(module.env))
  const from = read(FROM)
  const [module] = chosen
  if (chosen.length > 1) {
    throw fail(`set only one of ${chosen.map((m) => m.env).join(" and ")}`)
  }
  if (!module) {
    if (!from) return undefined
    throw fail(`${names.join(" or ")} must be set when ${FROM} is set`)
  }
  if (!from) throw fail(`${FROM} must be set when ${module.env} is set`)
  try {
    return { email: module.create(read(module.env) ?? ""), from }
  } catch {
    // the original error may quote the value
    throw fail(`${module.env} cannot be used; it needs ${module.expects}`)
  }
}
