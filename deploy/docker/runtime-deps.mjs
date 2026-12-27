// Copies the packages the server bundles leave out, with everything they need, from the checked
// install: the image runs the very files the lockfile names. Usage: runtime-deps.mjs <folder>
import { cpSync, readFileSync, realpathSync } from "node:fs"
import { join } from "node:path"

const KEPT = {
  "apps/api": ["better-sqlite3", "@hono/node-server", "hono", "undici", "zod"],
  "apps/storefront": ["markdown-it"],
}
const target = process.argv[2]
const read = (folder) => JSON.parse(readFileSync(join(folder, "package.json"), "utf8"))
const copied = new Map()

function copy(name, modules) {
  const from = realpathSync(join(modules, name))
  const { version, dependencies = {} } = read(from)
  const known = copied.get(name)
  if (known === version) return
  if (known) throw new Error(`${name} is needed as ${known} and as ${version}`)
  copied.set(name, version)
  cpSync(from, join(target, "node_modules", name), {
    recursive: true,
    dereference: true,
    filter: (path) => !path.slice(from.length).startsWith("/node_modules"),
  })
  // pnpm puts what a package needs beside it
  const beside = from.slice(0, -name.length)
  for (const dependency of Object.keys(dependencies)) copy(dependency, beside)
}

for (const [app, names] of Object.entries(KEPT)) {
  for (const name of names) copy(name, join(app, "node_modules"))
}
console.log([...copied].map(([name, version]) => `${name}@${version}`).join(" "))
