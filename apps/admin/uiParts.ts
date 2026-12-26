import { existsSync, readdirSync, readFileSync } from "node:fs"
import { basename, join } from "node:path"

const kit = (name: string) => join(import.meta.dirname, "../../packages", name, "src")

/** Names a file of the kit exports, types left out. */
function namesIn(file: string): string[] {
  const path = [file, `${file}.ts`, `${file}.tsx`].find(
    (name) => /\.tsx?$/.test(name) && existsSync(name),
  )
  if (!path) return []
  const text = readFileSync(path, "utf8")
  const listed = [...text.matchAll(/^export \{([^}]*)\}/gm)].flatMap(([, names = ""]) =>
    names.split(",").map((name) => name.trim()),
  )
  const own = [...text.matchAll(/^export (?:const|function|class) (\w+)/gm)].map(([, name]) => name)
  const passed = [...text.matchAll(/^export \* from "(.+?)"/gm)].flatMap(([, from = ""]) =>
    namesIn(join(path, "..", from)),
  )
  return [...listed, ...own, ...passed].flatMap((name) =>
    name && !name.startsWith("type ") ? (name.split(" as ").at(-1) ?? []) : [],
  )
}

/** Export of `@openmers/ui` → folder of its component, so that an app's frame loads only what the app uses. */
export function uiParts(): Record<string, string> {
  const src = kit("ui")
  const index = readFileSync(join(src, "index.ts"), "utf8")
  return Object.fromEntries(
    [...index.matchAll(/"\.\/components\/(.+?)"/g)].flatMap(([, part = ""]) =>
      namesIn(join(src, "components", part, "index.ts")).map((name) => [name, part]),
    ),
  )
}

/** Export of `@openmers/shop-ui` → file of its component. */
export function shopUiParts(): Record<string, string> {
  const src = join(kit("shop-ui"), "components")
  return Object.fromEntries(
    readdirSync(src).flatMap((file) =>
      namesIn(join(src, file)).map((name) => [name, basename(file, ".tsx")]),
    ),
  )
}
