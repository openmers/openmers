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

// A cart or order asks the database many times, so the API runs near it instead of near the visitor.
// By the database's data center, else by its region: one region spans up to 60 ms (Lisbon to Warsaw).
const NEAR_DATABASE = {
  LIS: "aws:eu-south-2",
  MAD: "aws:eu-south-2",
  LHR: "aws:eu-west-2",
  DUB: "aws:eu-west-1",
  AMS: "gcp:europe-west4",
  FRA: "aws:eu-central-1",
  MXP: "aws:eu-south-1",
  ARN: "aws:eu-north-1",
  WAW: "gcp:europe-central2",
  SJC: "aws:us-west-1",
  LAX: "aws:us-west-1",
  NRT: "aws:ap-northeast-1",
  WEUR: "aws:eu-west-3",
  EEUR: "aws:eu-central-1",
  ENAM: "aws:us-east-1",
  WNAM: "aws:us-west-2",
  APAC: "aws:ap-southeast-1",
  OC: "aws:ap-southeast-2",
}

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
  const near = NEAR_DATABASE[ids.colo] ?? NEAR_DATABASE[ids.region]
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
    ...(near
      ? [
          [
            '  "compatibility_date"',
            `  "placement": { "region": "${near}" },\n  "compatibility_date"`,
          ],
        ]
      : []),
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

/** Whether an upload was refused only for a slow start, which another try can pass. */
export const hitStartupLimit = (output) => /startup exceeded CPU time limit/i.test(output)
