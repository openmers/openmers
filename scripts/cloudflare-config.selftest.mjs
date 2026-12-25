// Self-test: the templates still have every value a shop's config replaces.
import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { filesOf, frameHeaders, imageOrigins } from "./app-frame.mjs"
import { hitStartupLimit, shopConfigs, withShopUrl, withUrl } from "./cloudflare-config.mjs"
import { withPreviousAssets } from "./previous-assets.mjs"

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8")
const templates = [read("apps/api/wrangler.jsonc"), read("apps/storefront/wrangler.jsonc")]
const ids = { database: "db-id", cache: "kv-id" }
const [api, storefront] = shopConfigs("my-shop", ids, ...templates)
const code = (text) => text.replace(/^\s*\/\/.*$/gm, "")
const parsed = JSON.parse(code(api).replace(/,(\s*[}\]])/g, "$1"))
assert.equal(parsed.name, "my-shop-api")
assert.equal(parsed.d1_databases[0].database_id, "db-id")
assert.equal(parsed.kv_namespaces[0].id, "kv-id")
assert.equal(parsed.queues.producers[0].queue, parsed.queues.consumers[0].queue)
assert.equal(JSON.parse(code(storefront)).services[0].service, "my-shop-api")
for (const config of [api, storefront]) {
  const filled = withShopUrl(withUrl(config, "https://x-api.workers.dev"), "https://x.workers.dev")
  assert.ok(!code(filled).includes("REPLACE_"))
}
assert.equal(parsed.placement, undefined)
const [other] = shopConfigs("other", { ...ids, colo: "IAD", region: "ENAM" }, ...templates)
assert.ok(code(other).includes('"placement": { "region": "aws:us-east-1" }'))
const [lisbon] = shopConfigs("lisbon", { ...ids, colo: "LIS", region: "WEUR" }, ...templates)
assert.ok(lisbon.includes('"region": "aws:eu-south-2"'))
assert.notEqual(other.match(/namespace_id": "(\d+)/)[1], api.match(/namespace_id": "(\d+)/)[1])

assert.ok(hitStartupLimit("   - Error: Script startup exceeded CPU time limit.\n [code: 10021]"))
assert.ok(!hitStartupLimit("Uncaught ReferenceError: x is not defined [code: 10021]"))

// Each deploy carries its own files and those of the deploy before it, never older ones.
const dir = mkdtempSync(join(tmpdir(), "openmers-assets-"))
const deployed = ["a", "b", "c"].map((build) => {
  const assets = join(dir, "assets")
  rmSync(assets, { recursive: true, force: true })
  mkdirSync(assets)
  writeFileSync(join(assets, `${build}.css`), build)
  withPreviousAssets(assets, join(dir, "kept"))()
  return readdirSync(assets).sort().join()
})
rmSync(dir, { recursive: true })
assert.deepEqual(deployed, ["a.css", "a.css,b.css", "b.css,c.css"])

// The frame of small apps goes to the storefront with what it loads later, and shows the shop's images.
const built = {
  "view-1.js": 'import"./react-1.js";()=>import(`./chart-1.js`)',
  "chart-1.js": "math.js",
  "react-1.js": "",
}
const wanted = filesOf('<script src="/admin/assets/view-1.js">', (file) => built[file] ?? null)
assert.deepEqual(wanted.sort(), ["chart-1.js", "react-1.js", "view-1.js"])
const images = imageOrigins([
  '"OPENMERS_MEDIA_URL": "https://cdn.test/x", "OTHER": "https://no.test"',
])
assert.deepEqual(images, ["https://cdn.test"])
assert.match(
  frameHeaders(images, ""),
  /assets\/\*\n.+\n {2}Cache-Control: public, max-age=31536000/,
)
assert.match(frameHeaders(images, ""), /img-src 'self' data: blob: https:\/\/cdn\.test;/)
console.log("cloudflare-config self-test ok")
