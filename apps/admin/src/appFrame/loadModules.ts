import type { AppPage } from "@openmers/contract/appFrame"
import type { ComponentType } from "react"

type Exports = Record<string, unknown>

/** Evaluates an app's compiled files, on first import each, and answers its page component. */
export function loadModules(
  page: AppPage,
  provided: Record<string, unknown>,
): ComponentType<Record<string, unknown>> {
  const loaded = new Map<string, { exports: Exports }>()

  function nameOf(from: string, target: string): string {
    const path = new URL(target, `http://app/${from}`).pathname.slice(1)
    const name = ["", ".tsx", ".ts", ".jsx"]
      .map((end) => path + end)
      .find((candidate) => Object.hasOwn(page.modules, candidate))
    if (!name) throw new Error(`${from}: no file for import "${target}"`)
    return name
  }

  function load(name: string): Exports {
    const known = loaded.get(name)
    if (known) return known.exports
    const module = { exports: {} as Exports }
    loaded.set(name, module)
    const require = (target: string) => {
      if (target.startsWith(".")) return load(nameOf(name, target))
      if (Object.hasOwn(provided, target)) return provided[target]
      throw new Error(`${name}: "${target}" is not available to apps`)
    }
    // The frame is the wall: no origin, no network, no way out but the messages to the admin.
    const code = `${page.modules[name]}\n//# sourceURL=${name}`
    new Function("require", "module", "exports", code)(require, module, module.exports)
    return module.exports
  }

  const component = load(page.entry).default
  if (typeof component !== "function") throw new Error(`${page.entry} has no default export`)
  return component as ComponentType<Record<string, unknown>>
}
