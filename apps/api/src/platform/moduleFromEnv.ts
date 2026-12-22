/** What an e-mail and an SMS module have in common. */
type Module<P> = { env: string; expects: string; create(value: string): P }

export type Chosen<P> = {
  provider: P
  from: string
  /** Why nothing can leave; `provider` then refuses every message with it. */
  problem?: string
}

/**
 * Picks the module whose environment variable is set; `undefined` when none is, and messages are then
 * logged as skipped. Half a configuration, or two, must not take the shop down: every message fails
 * with the reason (variable names only, never a value) and the outbox sends it again later.
 */
export function moduleFromEnv<P>(
  modules: readonly Module<P>[],
  env: Readonly<Record<string, unknown>>,
  fromVariable: string,
  refuse: (send: () => Promise<never>) => P,
): Chosen<P> | undefined {
  const read = (name: string) => {
    const value = env[name]
    return typeof value === "string" && value !== "" ? value : undefined
  }
  const chosen = modules.filter((module) => read(module.env))
  const from = read(fromVariable)
  const [module] = chosen
  const broken = (problem: string): Chosen<P> => ({
    provider: refuse(async () => {
      throw new Error(problem)
    }),
    from: from ?? "",
    problem,
  })
  if (chosen.length > 1) {
    return broken(`set only one of ${chosen.map((m) => m.env).join(" and ")}`)
  }
  if (!module) {
    if (!from) return undefined
    const names = modules.map((m) => m.env).join(" or ")
    return broken(`${names} must be set when ${fromVariable} is set`)
  }
  if (!from) return broken(`${fromVariable} must be set when ${module.env} is set`)
  try {
    return { provider: module.create(read(module.env) ?? ""), from }
  } catch {
    // the original error may quote the value
    return broken(`${module.env} cannot be used; it needs ${module.expects}`)
  }
}
