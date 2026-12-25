// Packs the ready examples of small apps (apps/admin/src/storeAppExamples) for the API, which hands them to the agent.
import { readdirSync, readFileSync, writeFileSync } from "node:fs"
import { join, relative } from "node:path"
import { fileURLToPath } from "node:url"

const from = fileURLToPath(new URL("../apps/admin/src/storeAppExamples/", import.meta.url))
const folders = readdirSync(from, { withFileTypes: true }).filter((entry) => entry.isDirectory())
const examples = Object.fromEntries(
  folders
    .map(({ name }) => name)
    .sort()
    .map((name) => [
      name,
      Object.fromEntries(
        readdirSync(`${from}${name}`, { recursive: true, withFileTypes: true })
          .filter((entry) => entry.isFile())
          .map((entry) => relative(`${from}${name}`, join(entry.parentPath, entry.name)))
          // tests are for whoever reads the example, not for the shop
          .filter((file) => !file.startsWith("tests/"))
          .sort()
          .map((file) => [file, readFileSync(`${from}${name}/${file}`, "utf8")]),
      ),
    ]),
)
const to = new URL("../apps/api/src/admin/storeApps/examples.json", import.meta.url)
writeFileSync(to, `${JSON.stringify(examples, null, 2)}\n`)
