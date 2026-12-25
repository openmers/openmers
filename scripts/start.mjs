// `pnpm start`: the whole shop as one process on Node.js + SQLite. Builds the API, admin and storefront,
// creates `.env` with fresh secrets on the first run and starts the server. Data lives in `data/`.
import { spawn, spawnSync } from "node:child_process"
import { randomBytes } from "node:crypto"
import { existsSync, mkdirSync, writeFileSync } from "node:fs"
import { createRequire } from "node:module"
import { join } from "node:path"
import { loadEnvFile } from "node:process"

const root = join(import.meta.dirname, "..")
const envFile = join(root, ".env")

if (!existsSync(envFile)) {
  const secret = () => randomBytes(32).toString("base64url")
  writeFileSync(
    envFile,
    [
      "# Created by `pnpm start`. Keep a copy of both secrets: without OPENMERS_KEK the stored payment keys",
      "# cannot be read again. Every other setting is described in .env.example.",
      `OPENMERS_AUTH_SECRET=${secret()}`,
      `OPENMERS_KEK=${secret()}`,
      "",
    ].join("\n"),
    { mode: 0o600 },
  )
  console.log("Created .env with new secrets.")
}
// Values already set in the shell win over the file.
loadEnvFile(envFile)

const builds = [
  ["@openmers/api-app", "run", "build:node"],
  ["@openmers/admin-app", "run", "build"],
  ["@openmers/storefront-app", "exec", "astro", "build"],
]
for (const [app, ...command] of builds) {
  console.log(`Building ${app}…`)
  const built = spawnSync("pnpm", ["--filter", app, ...command], { cwd: root, encoding: "utf8" })
  if (built.status !== 0) {
    console.error(built.stdout, built.stderr)
    process.exit(1)
  }
}

const api = join(root, "apps/api")
const data = join(root, "data")
mkdirSync(data, { recursive: true })
const port = process.env.PORT || "3000"
const defaults = {
  NODE_ENV: "production",
  PORT: port,
  OPENMERS_DB: join(data, "shop.sqlite"),
  OPENMERS_STORAGE_DIR: join(data, "uploads"),
  OPENMERS_MIGRATIONS_DIR: join(root, "packages/db/migrations"),
  OPENMERS_ADMIN_DIR: join(root, "apps/admin/dist"),
  OPENMERS_STOREFRONT_DIR: join(root, "apps/storefront/dist"),
  OPENMERS_API_ORIGIN: `http://127.0.0.1:${port}`,
  OPENMERS_PUBLIC_URL: `http://localhost:${port}`,
}
if (process.argv.includes("--apps")) {
  // The runtime of small apps comes with the tools of the tests. No sandbox is around it here, so this is for apps
  // you write yourself; https://docs.openmers.com/agent/small-apps has the setup for a shop on the internet.
  const below = (file, name) => createRequire(file).resolve(name)
  const tools = below(below(join(root, "apps/api/x.js"), "@openmers/test-utils"), "miniflare")
  defaults.OPENMERS_WORKERD = createRequire(tools)("workerd").default
  defaults.OPENMERS_WORKERD_SANDBOX = "none"
  console.log("Small apps are on, for developing on this computer only.")
}
// An empty value in `.env` means "not set", as in `.env.example`.
const set = Object.fromEntries(Object.entries(process.env).filter(([, value]) => value !== ""))
const server = spawn(process.execPath, ["dist/server.js"], {
  cwd: api,
  env: { ...defaults, ...set },
  stdio: "inherit",
})
console.log(`Shop: http://localhost:${port}  Admin: http://localhost:${port}/admin`)
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => server.kill(signal))
server.on("exit", (code) => process.exit(code ?? 0))
