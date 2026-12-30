import type { DraftReview } from "./types"

/** The keys an app needs, each once with every host it may go to. */
export function keysOf(services: DraftReview["services"]) {
  const names = new Set(services.flatMap(({ key }) => key ?? []))
  return [...names].map((name) => {
    const uses = services.filter(({ key }) => key === name)
    return {
      name,
      label: uses.find(({ label }) => label)?.label ?? null,
      hosts: uses.map(({ host }) => host),
      ready: uses.every(({ ready }) => ready),
      optional: uses.every(({ optional }) => optional),
    }
  })
}
