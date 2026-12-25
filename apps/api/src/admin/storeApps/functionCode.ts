import type { StoreAppManifest } from "@openmers/core"
import { transform } from "sucrase"

type Files = Readonly<Record<string, string>>

const IMPORT = /(\bfrom\s*|\bimport\s*\(?\s*)(["'])([^"'\n]+)\2/g

/** The file an import points to; `./link`, `./link.js` and `./link.ts` all find `link.ts`. */
function target(files: Files, from: string, name: string): string | undefined {
  const path = new URL(name, `http://app/${from}`).pathname.slice(1)
  const tries = [path, `${path}.ts`, `${path}.js`, path.replace(/\.js$/, ".ts")]
  return tries.find((file) => /\.[jt]s$/.test(file) && Object.hasOwn(files, file))
}

const moduleName = (file: string) => file.replace(/\.ts$/, ".js")

export type FunctionCode = {
  entry: string
  /** Scripts by name, `.ts` files as `.js`. */
  modules: Record<string, string>
  /** The files they were made of. */
  sources: string[]
  /** Imports that lead nowhere. */
  problems: string[]
}

/** A function's file with all it imports as plain ES modules, and nothing else of the app. */
export function functionCode(files: Files, file: string): FunctionCode {
  const code: FunctionCode = { entry: moduleName(file), modules: {}, sources: [], problems: [] }
  const add = (name: string) => {
    if (code.sources.includes(name)) return
    code.sources.push(name)
    code.modules[moduleName(name)] = "" // keeps both lists in the same order
    const script = transform(files[name] ?? "", {
      transforms: name.endsWith(".ts") ? ["typescript"] : [],
      disableESTransforms: true,
      filePath: name,
    }).code
    const up = "../".repeat(name.split("/").length - 1) || "./"
    code.modules[moduleName(name)] = script.replace(IMPORT, (all, before, quote, wanted) => {
      if (!wanted.startsWith(".")) {
        code.problems.push(
          `${name}: a function can import only the app's own files, not "${wanted}"`,
        )
        return all
      }
      const found = target(files, name, wanted)
      if (!found) {
        code.problems.push(`${name}: no file for import "${wanted}"`)
        return all
      }
      add(found)
      return `${before}${quote}${up}${moduleName(found)}${quote}`
    })
  }
  add(file)
  return code
}

/** Every function of the app; one whose file cannot be read is left to `broken`. */
export function allFunctionCode(
  files: Files,
  { functions }: Pick<StoreAppManifest, "functions">,
  broken: (problem: string) => void,
): FunctionCode[] {
  return [...new Set(Object.values(functions).map(({ file }) => file))].flatMap((file) => {
    try {
      return [functionCode(files, file)]
    } catch (error) {
      const message = error instanceof Error ? error.message : "cannot be read"
      broken(message.includes(file) ? message : `${file}: ${message}`)
      return []
    }
  })
}
