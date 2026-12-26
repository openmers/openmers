import { cpSync, existsSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs"
import { join, relative } from "node:path"
import { catalogKey } from "@openmers/contract/appCatalog"
import { appKeyOf } from "./folder"
import { installSkills } from "./skills"

const root = join(import.meta.dirname, "../../../..")

/** A new app from `templates/app`, named after its folder. */
export function newApp(folder: string): void {
  const key = appKeyOf(folder)
  if (!catalogKey.safeParse(key).success) {
    throw new Error(
      "the name of the folder becomes the key of the app: 2-40 of a-z, 0-9 and dashes",
    )
  }
  if (existsSync(folder) && readdirSync(folder).length > 0) {
    throw new Error(`${folder} is not empty`)
  }
  cpSync(join(root, "templates/app"), folder, { recursive: true })
  installSkills(folder)
  // git would obey a file of this name in the template too
  renameSync(join(folder, "gitignore"), join(folder, ".gitignore"))
  const edit = (name: string, change: (text: string) => string) =>
    writeFileSync(join(folder, name), change(readFileSync(join(folder, name), "utf8")))
  const base = relative(folder, join(root, "templates/tsconfig.app.json")).replaceAll("\\", "/")
  edit("tsconfig.json", (text) => text.replace("../tsconfig.app.json", base))
  const name = key.charAt(0).toUpperCase() + key.slice(1).replaceAll("-", " ")
  edit("app.json", (text) => text.replace('"Delivery note"', JSON.stringify(name)))
  edit("README.md", (text) =>
    text.replace("# Delivery note", `# ${name}`).replaceAll("delivery-note", key),
  )
}
