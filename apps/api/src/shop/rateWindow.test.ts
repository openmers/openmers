import type { Platform } from "@openmers/core"
import { describe, expect, it } from "vitest"
import { recordWindowEvent, windowLimitAllows } from "./rateWindow"

type Bucket = { count: number; resetAt: number }

/** Never expires entries on its own, so stale buckets reach the code under test. */
function fakeCache(entries: Record<string, Bucket> = {}) {
  const store = new Map<string, unknown>(Object.entries(entries))
  const ttls = new Map<string, number | undefined>()
  const cache: Platform["cache"] = {
    get: async <T>(key: string) => store.get(key) as T | undefined,
    set: async (key, value, opts) => {
      store.set(key, value)
      ttls.set(key, opts?.ttlSeconds)
    },
    delete: async (key) => {
      store.delete(key)
    },
  }
  return { platform: { cache }, store, ttls }
}

describe("windowLimitAllows", () => {
  it("allows when no bucket exists", async () => {
    const { platform } = fakeCache()
    expect(await windowLimitAllows(platform, ["a"], 1, 1000)).toBe(true)
  })

  it("treats an expired bucket (resetAt <= now) as empty", async () => {
    const { platform } = fakeCache({ a: { count: 99, resetAt: 1000 } })
    expect(await windowLimitAllows(platform, ["a"], 1, 1000)).toBe(true)
  })

  it("blocks at count >= limit on any one of several keys", async () => {
    const { platform } = fakeCache({
      a: { count: 1, resetAt: 5000 },
      b: { count: 3, resetAt: 5000 },
    })
    expect(await windowLimitAllows(platform, ["a", "b"], 3, 1000)).toBe(false)
    expect(await windowLimitAllows(platform, ["a", "b"], 4, 1000)).toBe(true)
  })
})

describe("recordWindowEvent", () => {
  it("starts a fresh window at now when no live bucket exists", async () => {
    const { platform, store, ttls } = fakeCache({ old: { count: 7, resetAt: 1000 } })
    await recordWindowEvent(platform, ["new", "old"], 60_000, 1000)
    expect(store.get("new")).toEqual({ count: 1, resetAt: 61_000 })
    expect(store.get("old")).toEqual({ count: 1, resetAt: 61_000 })
    expect(ttls.get("new")).toBe(60)
  })

  it("never extends the window on a hit", async () => {
    const { platform, store, ttls } = fakeCache({ a: { count: 2, resetAt: 10_000 } })
    await recordWindowEvent(platform, ["a"], 60_000, 4_500)
    expect(store.get("a")).toEqual({ count: 3, resetAt: 10_000 })
    expect(ttls.get("a")).toBe(6)
  })

  it("keeps ttlSeconds at least 1", async () => {
    const { platform, ttls } = fakeCache({ a: { count: 1, resetAt: 1001 } })
    await recordWindowEvent(platform, ["a"], 60_000, 1000)
    expect(ttls.get("a")).toBe(1)
    await recordWindowEvent(platform, ["z"], 0, 1000)
    expect(ttls.get("z")).toBe(1)
  })
})
