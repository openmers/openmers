// Load measurement on the built servers: `pnpm load [products]` (default 10,000). Prints p50/p95 and
// throughput per target for one client and for twenty. Not part of CI: the numbers belong to the machine.
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { createNodePlatform } from "../../apps/api/src/platform/node"
import { openNodeSqlite } from "../../apps/api/src/platform/node/sqlite"
import { fullReindexChunk } from "../../packages/core/src"
import { seedProducts } from "../../packages/test-utils/src"
import build from "../money/support/build"
import { createOutside } from "../money/support/outside"
import { newSettings, type RunningShop, startNode, startWorker } from "../money/support/servers"
import { openShop } from "../money/support/shop"

build()
const PRODUCTS = Number(process.argv[2] ?? 10_000)
const RUN_MS = 1_500
const CLIENTS = [1, 20]

type Call = (shop: RunningShop, client: number) => Promise<number>
const pick = (n: number) => Math.floor(Math.random() * n)
/** Each virtual client has its own public address, or the shop's request limits would answer. */
const from = (client: number) => ({ "x-forwarded-for": `93.184.${client >> 8}.${client & 255}` })

async function get(shop: RunningShop, client: number, path: string): Promise<number> {
  const res = await fetch(`${shop.url}/api/catalog/${path}`, { headers: from(client) })
  await res.arrayBuffer()
  return res.status
}

async function post(shop: RunningShop, client: number, path: string, body: object, cookie = "") {
  const res = await fetch(`${shop.url}/rpc/shop/${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "idempotency-key": crypto.randomUUID(),
      cookie,
      ...from(client),
    },
    body: JSON.stringify(body),
  })
  await res.arrayBuffer()
  const cookies = res.headers.getSetCookie().map((c) => c.split(";")[0])
  return { status: res.status, cookie: cookies.join("; ") }
}

let nextClient = 256
function scenarios(variants: string[]): Record<string, Call> {
  const variant = () => variants[pick(variants.length)]
  return {
    // random bounds and slugs, so the edge cache of the Worker answers next to nothing
    "catalog list": (shop, c) => get(shop, c, `list?limit=24&priceMin=${pick(90_000)}`),
    "list by price": (shop, c) => get(shop, c, `list?limit=24&sort=price&priceMax=${pick(90_000)}`),
    search: (shop, c) =>
      get(shop, c, `search?q=${["aurora", "lamp", "cobalt"][pick(3)]}%20${pick(PRODUCTS)}`),
    "product page": (shop, c) =>
      get(shop, c, `product?slug=seed-0-${String(1 + pick(PRODUCTS)).padStart(5, "0")}`),
    "add to cart": async (shop) =>
      (await post(shop, nextClient++, "cart/addLine", { variant: variant(), quantity: 1 })).status,
    // cart, address, delivery and the reservation of the stock: one whole buyer
    checkout: async (shop) => {
      const client = nextClient++
      const cart = await post(shop, client, "cart/addLine", { variant: variant(), quantity: 1 })
      const shipping = {
        firstName: "Ada",
        lastName: "L",
        addressLine1: "Street 1",
        city: "Berlin",
        postalCode: "10115",
        country: "DE",
      }
      const email = `buyer${client}@example.com`
      await post(shop, client, "cart/setAddress", { shipping, email }, cart.cookie)
      await post(shop, client, "cart/setShippingMethod", { method: shippingMethod }, cart.cookie)
      const order = { paymentMethod: "cod", email }
      const { status } = await post(shop, client, "checkout/reserve", order, cart.cookie)
      return status === 409 ? 200 : status // sold out is an answer, not a failure
    },
  }
}

async function measure(shop: RunningShop, call: Call, clients: number) {
  const times: number[] = []
  let failed = 0
  const until = performance.now() + RUN_MS
  await Promise.all(
    Array.from({ length: clients }, async (_, client) => {
      while (performance.now() < until) {
        const started = performance.now()
        const status = await call(shop, 1 + ((client + times.length) % 250))
        times.push(performance.now() - started)
        if (status !== 200) failed++
      }
    }),
  )
  times.sort((a, b) => a - b)
  const at = (q: number) => (times[Math.floor(q * (times.length - 1))] ?? 0).toFixed(1)
  return {
    p50: at(0.5),
    p95: at(0.95),
    perSecond: Math.round((times.length * 1000) / RUN_MS),
    failed,
  }
}

const dir = mkdtempSync(join(tmpdir(), "openmers-load-"))
const database = join(dir, "shop.sqlite")
const settings = newSettings()
const outside = createOutside()
let shippingMethod = ""

try {
  // open the shop through the API, then fill the catalog straight into its database file
  const first = await startNode(outside, settings, database)
  const { admin } = await openShop(first, outside)
  await admin.must("admin/paymentMethods/create", {
    code: "cod",
    name: "Cash",
    handlerCode: "cashOnDelivery",
    handlerArgs: {},
  })
  shippingMethod = (await admin.must("admin/shippingMethods/list", {})).items[0].publicId
  await first.stop()

  const sqlite = openNodeSqlite(database)
  const seeded = performance.now()
  seedProducts(sqlite.write, { channelId: 1, count: PRODUCTS })
  const platform = createNodePlatform({ sqlite })
  for (let cursor: number | null = 0; cursor !== null; ) {
    cursor = (await fullReindexChunk(platform, { cursor, limit: 1000 })).nextCursor
  }
  sqlite.write.pragma("wal_checkpoint(TRUNCATE)")
  const variants = sqlite.write.prepare("SELECT public_id FROM product_variants").pluck().all()
  platform.close()
  console.log(
    `${PRODUCTS} products indexed in ${((performance.now() - seeded) / 1000).toFixed(1)} s`,
  )

  for (const [name, start] of [
    ["Workers + D1", startWorker],
    ["Node + SQLite", startNode],
  ] as const) {
    const shop = await start(outside, settings, database)
    const rows: Record<string, object> = {}
    for (const [scenario, call] of Object.entries(scenarios(variants as string[]))) {
      for (let i = 0; i < 30; i++) await call(shop, 1) // warm up
      for (const clients of CLIENTS) {
        rows[`${scenario} ×${clients}`] = await measure(shop, call, clients)
      }
    }
    console.log(name)
    console.table(rows)
    await shop.stop()
  }
} finally {
  rmSync(dir, { recursive: true, force: true })
}
process.exit(0)
