// `pnpm deploy:cloudflare <name>`: puts a shop on your Cloudflare account, or updates it. Creates what is
// missing (D1, KV, R2, queue, both secrets, two config files) and never changes a config file that exists.
import { spawnSync } from "node:child_process"
import { randomBytes } from "node:crypto"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import {
  hitStartupLimit,
  resourceNames,
  shopConfigs,
  withShopUrl,
  withUrl,
} from "./cloudflare-config.mjs"
import { withPreviousAssets } from "./previous-assets.mjs"

const root = join(import.meta.dirname, "..")
const name = process.argv[2] ?? ""
if (!/^[a-z][a-z0-9-]{1,40}$/.test(name)) {
  console.error("Usage: pnpm deploy:cloudflare <name>   (lower-case letters, digits and dashes)")
  process.exit(1)
}
const names = resourceNames(name)
const apiConfig = join(root, `apps/api/wrangler.${name}.jsonc`)
const storefrontConfig = join(root, `apps/storefront/wrangler.${name}.jsonc`)
const configs = [apiConfig, storefrontConfig]
const step = (text) => console.log(`\n▸ ${text}`)

function run(command, args, { env, mayFail = false, quiet = false } = {}) {
  const result = spawnSync(command, args, {
    cwd: root,
    env: { ...process.env, WRANGLER_HIDE_BANNER: "true", ...env },
    encoding: "utf8",
    stdio: ["inherit", "pipe", "pipe"],
  })
  const done = { ok: result.status === 0, out: result.stdout, err: result.stderr }
  return mayFail ? done : finish(done, { quiet })
}
const wrangler = (args, options) => run("pnpm", ["exec", "wrangler", ...args], options)

// Cloudflare times the start of the uploaded code once, on whatever machine it lands on: the same upload
// can be refused and then accepted.
function deploy(args, options) {
  for (let left = 2; left > 0; left--) {
    const result = wrangler(args, { ...options, mayFail: true, quiet: true })
    if (result.ok || !hitStartupLimit(result.out + result.err)) return finish(result, options)
    console.log("Cloudflare found the start too slow this time; trying again.")
  }
  return wrangler(args, options)
}
function finish(result, { quiet = false } = {}) {
  if (!result.ok) {
    console.error(result.out, result.err)
    process.exit(1)
  }
  if (!quiet) console.log(result.out.trim().split("\n").slice(-3).join("\n"))
  return result
}

if (!configs.every((file) => existsSync(file))) {
  step("Creating the database, cache, file storage and queue")
  const quiet = { quiet: true }
  const databaseId = () =>
    JSON.parse(wrangler(["d1", "list", "--json"], quiet).out).find((db) => db.name === names.db)
      ?.uuid
  const cacheId = () =>
    JSON.parse(wrangler(["kv", "namespace", "list"], quiet).out).find(
      (space) => space.title === names.cache,
    )?.id
  if (!databaseId()) wrangler(["d1", "create", names.db], quiet)
  if (!cacheId()) wrangler(["kv", "namespace", "create", names.cache], quiet)
  const buckets = wrangler(["r2", "bucket", "list"], quiet).out
  if (!buckets.split(/\s+/).includes(names.media)) {
    wrangler(["r2", "bucket", "create", names.media], quiet)
  }
  const queues = wrangler(["queues", "list"], quiet).out
  if (!queues.split(/[\s│|]+/).includes(names.jobs)) {
    wrangler(["queues", "create", names.jobs], quiet)
  }
  const database = databaseId()
  const cache = cacheId()
  if (!database || !cache) {
    console.error("Cloudflare did not list the new database or cache; run the command again.")
    process.exit(1)
  }
  // Only makes the shop faster, so a missing answer is no reason to stop.
  const asked = wrangler(
    ["d1", "execute", names.db, "--remote", "--json", "--command", "select 1"],
    { mayFail: true, quiet: true },
  ).out
  const servedBy = (what) => asked.match(new RegExp(`"served_by_${what}":\\s*"(\\w+)"`))?.[1]
  const [api, storefront] = shopConfigs(
    name,
    { database, cache, colo: servedBy("colo"), region: servedBy("region") },
    readFileSync(join(root, "apps/api/wrangler.jsonc"), "utf8"),
    readFileSync(join(root, "apps/storefront/wrangler.jsonc"), "utf8"),
  )
  if (!existsSync(apiConfig)) writeFileSync(apiConfig, api)
  if (!existsSync(storefrontConfig)) writeFileSync(storefrontConfig, storefront)
  console.log(`Wrote ${configs.join(" and ")}`)
}

step("Building")
const buildEnv = { OPENMERS_WRANGLER_CONFIG: `./wrangler.${name}.jsonc` }
run("pnpm", ["build:cloudflare"], { env: buildEnv, quiet: true })

step("Applying database migrations")
// Needs no confirmation: without a terminal wrangler answers its own question with yes.
wrangler(["d1", "migrations", "apply", "DB", "--remote", "-c", apiConfig], {
  env: { CI: "true" },
})

step("Deploying the API and admin")
const kept = (part) => join(root, ".wrangler", name, `assets-${part}`)
const adminDone = withPreviousAssets(join(root, "apps/api/dist/assets/admin/assets"), kept("admin"))
const stored = wrangler(["secret", "list", "-c", apiConfig], { mayFail: true, quiet: true })
const missing = ["OPENMERS_AUTH_SECRET", "OPENMERS_KEK"].filter(
  (secret) => !(stored.ok && stored.out.includes(`"${secret}"`)),
)
const deployArgs = ["deploy", "-c", apiConfig]
if (missing.length > 0) {
  const dir = join(root, ".wrangler", name)
  const file = join(dir, "secrets.env")
  mkdirSync(dir, { recursive: true })
  // A run that failed after this point left its values here; they are used again.
  if (!existsSync(file)) {
    const lines = missing.map((secret) => `${secret}=${randomBytes(32).toString("base64url")}`)
    writeFileSync(file, `${lines.join("\n")}\n`, { mode: 0o600 })
  }
  deployArgs.push("--secrets-file", file)
  console.log(`New secrets are in ${file}. Keep a copy: Cloudflare never shows them again, and`)
  console.log("without OPENMERS_KEK the stored payment keys cannot be read.")
}
const deployed = deploy(deployArgs)
const url = deployed.out.match(/https:\/\/\S+\.workers\.dev/)?.[0]

// The address is only known after the first deploy; both Workers need it.
const changed = url
  ? configs.map((file) => {
      const before = readFileSync(file, "utf8")
      const after = withUrl(before, url)
      if (after !== before) writeFileSync(file, after)
      return after !== before
    })
  : [false, false]
if (changed[0]) deploy(["deploy", "-c", apiConfig], { quiet: true })
adminDone()
if (changed[1]) {
  run("pnpm", ["--filter", "@openmers/storefront-app", "build:cloudflare"], {
    env: buildEnv,
    quiet: true,
  })
}

step("Deploying the storefront")
const shopDone = withPreviousAssets(
  join(root, "apps/storefront/dist-cloudflare/client/_astro"),
  kept("shop"),
)
const shop = deploy(["deploy", "-c", "apps/storefront/dist-cloudflare/server/wrangler.json"])
shopDone()
const shopUrl = shop.out.match(/https:\/\/\S+\.workers\.dev/)?.[0]

// Known only now on a first deploy; the API sends buyers and e-mail links there.
if (shopUrl) {
  const before = readFileSync(apiConfig, "utf8")
  const after = withShopUrl(before, shopUrl)
  if (after !== before) {
    writeFileSync(apiConfig, after)
    deploy(["deploy", "-c", apiConfig], { quiet: true })
  }
}

console.log(`\nShop:  ${shopUrl ?? "see the routes in your storefront config"}`)
const adminUrl = shopUrl ?? url
console.log(`Admin: ${adminUrl ? `${adminUrl}/admin/` : "/admin/ on your shop's address"}`)
console.log("On a new shop, open the admin now: whoever opens it first creates the owner account.")
