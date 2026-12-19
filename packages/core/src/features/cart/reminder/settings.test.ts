import { describe, expect, it } from "vitest"
import type { SettingRow } from "../../settings"
import {
  CART_REMINDER_DEFAULTS,
  CART_REMINDER_DELAY_HOURS_KEY,
  CART_REMINDER_ENABLED_KEY,
  readCartReminderSettings,
} from "./settings"

const row = (scope: "global" | "channel", scopeId: number, key: string, value: unknown) =>
  ({ scope, scopeId, key, value }) satisfies SettingRow

describe("readCartReminderSettings", () => {
  it("returns defaults for empty rows", () => {
    expect(readCartReminderSettings([], 1)).toEqual(CART_REMINDER_DEFAULTS)
    expect(readCartReminderSettings([], null)).toEqual(CART_REMINDER_DEFAULTS)
  })

  it("falls back to 24 for out-of-range delay hours", () => {
    for (const value of [0, 999]) {
      const rows = [row("channel", 1, CART_REMINDER_DELAY_HOURS_KEY, value)]
      expect(readCartReminderSettings(rows, 1).delayHours).toBe(24)
    }
  })

  it("prefers the channel row over the global row", () => {
    const rows = [
      row("global", 0, CART_REMINDER_ENABLED_KEY, false),
      row("global", 0, CART_REMINDER_DELAY_HOURS_KEY, 12),
      row("channel", 1, CART_REMINDER_ENABLED_KEY, true),
      row("channel", 1, CART_REMINDER_DELAY_HOURS_KEY, 48),
    ]
    expect(readCartReminderSettings(rows, 1)).toEqual({ enabled: true, delayHours: 48 })
    expect(readCartReminderSettings(rows, 2)).toEqual({ enabled: false, delayHours: 12 })
  })
})
