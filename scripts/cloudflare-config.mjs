// Turns the two committed wrangler templates into the config of one shop (`deploy-cloudflare.mjs`).

/** Stands in the config until the first deploy tells the real address. */
const NO_URL = "https://REPLACE_ME.example.com"

const NO_SHOP_URL = "https://REPLACE_SHOP.example.com"

export const resourceNames = (name) => ({
  db: name,
  cache: `${name}-cache`,
  media: `${name}-media`,
  jobs: `${name}-jobs`,
})

function replaceAll(text, pairs) {
  let out = text
  for (const [from, to] of pairs) {
    if (!out.includes(from)) throw new Error(`the wrangler template no longer contains ${from}`)
    out = out.replaceAll(from, to)
  }
  return out
}

/** Rate limit namespaces must differ between the shops of one account. */
function rateLimitBase(name) {
  let hash = 0
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) % 90_000
  return (10_000 + hash) * 10
}

export function shopConfigs(name, ids, apiTemplate, storefrontTemplate) {
  const names = resourceNames(name)
  const base = rateLimitBase(name)
  const api = replaceAll(apiTemplate, [
    ['"name": "openmers-api"', `"name": "${name}-api"`],
    ['"database_name": "openmers"', `"database_name": "${names.db}"`],
    ["REPLACE_ME_D1_DATABASE_ID", ids.database],
    ["REPLACE_ME_KV_NAMESPACE_ID", ids.cache],
    ['"openmers-media"', `"${names.media}"`],
    ['"openmers-jobs"', `"${names.jobs}"`],
    ['"7001"', `"${base + 1}"`],
    ['"7002"', `"${base + 2}"`],
    ['"7003"', `"${base + 3}"`],
    // only needed for cache purges on your own domain
    ['"CF_ZONE_ID": "REPLACE_ME_ZONE_ID"', '// "CF_ZONE_ID": ""'],
  ])
  const storefront = replaceAll(storefrontTemplate, [
    ['"name": "openmers-storefront"', `"name": "${name}"`],
    ['"service": "openmers-api"', `"service": "${name}-api"`],
    ["https://api.example.com", NO_URL],
  ])
  return [api, storefront]
}

/** Fills in the address a first deploy got; a config that already has one is left alone. */
export const withUrl = (config, url) => config.replaceAll(NO_URL, url)
export const withShopUrl = (config, url) => config.replaceAll(NO_SHOP_URL, url)
