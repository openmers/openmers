import { existsSync, readdirSync, readFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { isAppFile } from "@openmers/contract/appFiles"
import { codeProblems } from "../admin/storeApps/check"
import { uiProblems } from "../admin/storeApps/uiProblems"

/** The files of the app in a folder, by their path in it; tests, notes and settings of an editor stay behind. */
export function readAppFolder(folder: string): Record<string, string> {
  const walk = (under: string): string[] =>
    readdirSync(join(folder, under), { withFileTypes: true }).flatMap((entry) => {
      const name = under ? `${under}/${entry.name}` : entry.name
      if (entry.isDirectory()) return isAppFile(`${name}/a.ts`) ? walk(name) : []
      return entry.isFile() && isAppFile(name) ? [name] : []
    })
  const names = walk("").sort()
  return Object.fromEntries(names.map((name) => [name, readFileSync(join(folder, name), "utf8")]))
}

/** The folder with the `app.json` that `path` lies in. */
export function appFolderOf(path: string): string {
  for (let at = resolve(path); ; at = dirname(at)) {
    if (existsSync(join(at, "app.json"))) return at
    if (dirname(at) === at) throw new Error(`there is no app.json above ${path}`)
  }
}

/** The name of the folder is the key of the app, as when it is uploaded. */
export const appKeyOf = (folder: string): string =>
  (folder.split(/[\\/]/).at(-1) ?? "").toLowerCase().replace(/[ _]+/g, "-")

export const problemsOf = (files: Record<string, string>): string[] => [
  ...codeProblems(files),
  ...uiProblems(files),
]
