// Self-test: the templates still have every value a shop's config replaces.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { shopConfigs, withShopUrl, withUrl } from "./cloudflare-config.mjs"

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
const [other] = shopConfigs("other", ids, ...templates)
assert.notEqual(other.match(/namespace_id": "(\d+)/)[1], api.match(/namespace_id": "(\d+)/)[1])
console.log("cloudflare-config self-test ok")
