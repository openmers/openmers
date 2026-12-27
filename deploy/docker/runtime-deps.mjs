// Copies the packages the server bundles leave out, with everything they need, from the checked
// install: the image runs the very files the lockfile names. Usage: runtime-deps.mjs <folder>
import { cpSync, readdirSync, readFileSync, realpathSync, statSync } from "node:fs"
import { join } from "node:path"

const SERVERS = { "apps/api": "dist/server.js", "apps/storefront": "dist/server" }
const target = process.argv[2]
const read = (folder) => JSON.parse(readFileSync(join(folder, "package.json"), "utf8"))
const copied = new Map()

function copy(name, modules) {
  const from = realpathSync(join(modules, name))
  const { version, dependencies, peerDependencies = {}, peerDependenciesMeta = {} } = read(from)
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
  const peers = Object.keys(peerDependencies).filter(
    (peer) => !peerDependenciesMeta[peer]?.optional,
  )
  for (const needed of [...Object.keys(dependencies ?? {}), ...peers]) copy(needed, beside)
}

/** Text of a server bundle, one file or a folder of them. */
function bundle(path) {
  if (!statSync(path).isDirectory()) return readFileSync(path, "utf8")
  const files = readdirSync(path, { recursive: true }).filter((file) => /\.m?js$/.test(file))
  return files.map((file) => readFileSync(join(path, file), "utf8")).join("\n")
}

for (const [app, server] of Object.entries(SERVERS)) {
  const code = bundle(join(app, server))
  // import statements and `import("x")` only: a text that mentions a package is no use of it
  const uses = code.matchAll(
    /(?:^|[;}])\s*import\s*(?:[\w$*{][^"';]*?from\s*)?["']([^"'.][^"']*)["']|\bimport\(\s*["']([^"'.][^"']*)["']/gm,
  )
  const paths = [...uses].map((use) => `${use[1] ?? use[2]}/`)
  const imported = (name) => paths.some((path) => path.startsWith(`${name}/`))
  for (const name of Object.keys(read(app).dependencies).filter(imported)) {
    copy(name, join(app, "node_modules"))
  }
}
console.log([...copied].map(([name, version]) => `${name}@${version}`).join(" "))
