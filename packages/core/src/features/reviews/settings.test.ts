import { describe, expect, it } from "vitest"
import { NOW, reviewSetup } from "./__testing__/seed"
import { getReviewsSettings, REVIEWS_ENABLED_KEY, setReviewsEnabled } from "./settings"

const system = { type: "system" } as const

describe("getReviewsSettings", () => {
  it("defaults to disabled when no row exists", async () => {
    const s = await reviewSetup({ enabled: false })
    expect(await getReviewsSettings(s.platform.db)).toEqual({ enabled: false })
  })

  it("falls back to disabled for a non-boolean stored value", async () => {
    const s = await reviewSetup({ enabled: false })
    s.conn
      .prepare(
        `INSERT INTO settings (scope, scope_id, key, value, created_at, updated_at)
         VALUES ('built_in_app', 0, ?, ?, ?, ?)`,
      )
      .run(REVIEWS_ENABLED_KEY, JSON.stringify("yes"), NOW, NOW)
    expect(await getReviewsSettings(s.platform.db)).toEqual({ enabled: false })
  })
})

describe("setReviewsEnabled", () => {
  it("stores the flag so a later read sees it", async () => {
    const s = await reviewSetup({ enabled: false })
    expect(await setReviewsEnabled(s.platform, true, NOW, system)).toEqual({ enabled: true })
    expect(await getReviewsSettings(s.platform.db)).toEqual({ enabled: true })
    await setReviewsEnabled(s.platform, false, NOW + 1, system)
    expect(await getReviewsSettings(s.platform.db)).toEqual({ enabled: false })
  })
})
