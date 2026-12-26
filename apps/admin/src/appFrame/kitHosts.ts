import { type ComponentType, createElement, type ReactNode } from "react"

/** Where toasts and questions of the kit appear; only an app that uses them has these. */
export function kitHosts(kits: Record<string, unknown>): ReactNode {
  const ui = (kits["@openmers/ui"] ?? {}) as Record<string, unknown>
  return [ui.Toaster, ui.PromptHost].map((Host, at) =>
    Host ? createElement(Host as ComponentType, { key: at }) : null,
  )
}
