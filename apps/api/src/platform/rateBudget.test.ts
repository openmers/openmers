import { openTestDb } from "@openmers/test-utils"
import { describe, expect, it } from "vitest"
import { createNodePlatform } from "./node"
import { openNodeSqlite } from "./node/sqlite"

async function allowed(hit: () => Promise<{ ok: boolean }>): Promise<number> {
  let count = 0
  while ((await hit()).ok) count++
  return count
}

describe("node rate limit budgets", () => {
  it("gives general reads more room than login", async () => {
    const file = openTestDb({ file: true })
    const platform = createNodePlatform({ sqlite: openNodeSqlite(file.path), now: () => 1 })
    expect(await allowed(() => platform.rateLimit("shop:api:1.2.3.4"))).toBe(300)
    expect(await allowed(() => platform.rateLimit("shop:login:1.2.3.4"))).toBe(60)
    platform.close()
    file.close()
  })

  it("gives identity buckets a generous budget over the per-client one", async () => {
    const file = openTestDb({ file: true })
    const platform = createNodePlatform({ sqlite: openNodeSqlite(file.path), now: () => 1 })
    // Several times the strict (60) per-client login allowance.
    expect(await allowed(() => platform.rateLimit("adminLogin:email:ada@example.com"))).toBe(300)
    // Plenty of room for a bulk integration.
    expect(await allowed(() => platform.rateLimit("apiKey:7"))).toBe(600)
    // Brute-force and spam targets stay tight.
    expect(await allowed(() => platform.rateLimit("giftCardRedeem:ip:1.2.3.4"))).toBe(5)
    expect(await allowed(() => platform.rateLimit("blogComment:ip:1.2.3.4"))).toBe(10)
    platform.close()
    file.close()
  })

  it("locks a shop sign-in address out only for the admin login window", async () => {
    const file = openTestDb({ file: true })
    let clock = 1
    const platform = createNodePlatform({ sqlite: openNodeSqlite(file.path), now: () => clock })
    const key = "customerLogin:email:ada@example.com"
    expect(await allowed(() => platform.rateLimit(key))).toBe(300)
    expect(await platform.rateLimit(key)).toMatchObject({ ok: false })
    clock += 60_000
    expect((await platform.rateLimit(key)).ok).toBe(true)
    expect(await allowed(() => platform.rateLimit("coupon:cart:crt_1"))).toBe(20)
    platform.close()
    file.close()
  })
})
