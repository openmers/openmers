import { loadModules as load } from "@openmers/app-view/remote/modules"
import type { AppPage } from "@openmers/contract/appFrame"

/** An app's compiled files as functions. The frame is the wall: no origin, no network, no way out but the messages to the page around. */
export const scriptsOf = ({ entry, modules }: AppPage) => ({
  entry,
  modules: Object.fromEntries(
    Object.entries(modules).map(([name, code]) => [
      name,
      new Function("require", "module", "exports", `${code}\n//# sourceURL=${name}`) as never,
    ]),
  ),
})

export const loadModules = (page: AppPage, provided: Record<string, unknown>) =>
  load(scriptsOf(page), provided)
