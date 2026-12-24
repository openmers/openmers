import { prompt } from "@openmers/ui"
import { useBlocker } from "@tanstack/react-router"
import { m } from "../paraglide/messages.js"

/** Asks before unsaved edits are left behind; a navigation after saving passes `ignoreBlocker`. */
export function useUnsavedGuard(dirty: boolean, description: string): void {
  useBlocker({
    disabled: !dirty,
    enableBeforeUnload: dirty,
    shouldBlockFn: async () =>
      !(await prompt({
        title: m.discard_changes(),
        description,
        confirmText: m.discard(),
      })),
  })
}
