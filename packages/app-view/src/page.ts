import type { AppPage } from "@openmers/contract/appFrame"

type ModuleFunction = (
  require: (target: string) => unknown,
  module: { exports: Record<string, unknown> },
  exports: Record<string, unknown>,
) => void

/** A view's compiled files as functions, evaluated on first import. */
export type AppScripts = { entry: string; modules: Record<string, ModuleFunction> }

/** The files as one ES module with an `AppScripts` as its default export, so that nothing has to be evaluated from text. */
export function pageSource({ entry, modules }: AppPage): string {
  const files = Object.entries(modules).map(
    ([name, code]) => `${JSON.stringify(name)}: function (require, module, exports) {\n${code}\n}`,
  )
  return `export default { entry: ${JSON.stringify(entry)}, modules: {\n${files.join(",\n")}\n} }\n`
}
