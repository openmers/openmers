import { describe, expect, it } from "vitest"
import {
  type ApiKeyListItem,
  buildCreate,
  channelsLabel,
  emptyCreate,
  expiryOf,
  keyStatusColor,
  keyStatusLabel,
} from "./apiKeysForm"

const NOW = new Date("2026-06-15T12:00:00").getTime()

function key(over: Partial<ApiKeyListItem>): ApiKeyListItem {
  return { revokedAt: null, expiresAt: null, ...over } as ApiKeyListItem
}

describe("key status", () => {
  it("puts revoked before expired, and expires at the exact instant", () => {
    expect(keyStatusLabel(key({ revokedAt: 1, expiresAt: 1 }), NOW)).toBe("Revoked")
    expect(keyStatusColor(key({ revokedAt: 1 }), NOW)).toBe("red")
    expect(keyStatusLabel(key({ expiresAt: NOW }), NOW)).toBe("Expired")
    expect(keyStatusColor(key({ expiresAt: NOW }), NOW)).toBe("grey")
    expect(keyStatusLabel(key({ expiresAt: NOW + 1 }), NOW)).toBe("Active")
    expect(keyStatusColor(key({}), NOW)).toBe("green")
  })
})

describe("channelsLabel", () => {
  it("shows all channels for none, codes for known ids and the raw id otherwise", () => {
    expect(channelsLabel(null, undefined)).toBe("All channels")
    expect(channelsLabel([], [])).toBe("All channels")
    expect(channelsLabel(["c1", "c9"], [{ id: "c1", code: "web" }])).toBe("web, c9")
  })
})

describe("buildCreate", () => {
  it("reports every field error at once and returns no input", () => {
    const result = buildCreate({ ...emptyCreate, name: "  ", expiresOn: "2026-06-14" }, NOW)
    expect(result.input).toBeUndefined()
    expect(result.errors).toEqual({
      name: "Name is required.",
      permissions: "Select at least one permission.",
      expiresOn: "Pick a future date.",
    })
  })

  it("rejects names over 100 characters", () => {
    const result = buildCreate({ ...emptyCreate, name: "a".repeat(101), permissions: ["x"] }, NOW)
    expect(result.errors.name).toBe("Use at most 100 characters.")
  })

  it("accepts today (valid until local midnight) and trims the name", () => {
    const result = buildCreate(
      { name: " CI ", permissions: ["orders:read"], channelIds: ["c1"], expiresOn: "2026-06-15" },
      NOW,
    )
    expect(result.errors).toEqual({})
    expect(result.input).toEqual({
      name: "CI",
      permissions: ["orders:read"],
      channelIds: ["c1"],
      expiresAt: expiryOf("2026-06-15"),
    })
    expect(new Date(expiryOf("2026-06-15")).getHours()).toBe(23)
  })

  it("omits channels and expiry when not chosen", () => {
    const { input } = buildCreate({ ...emptyCreate, name: "k", permissions: ["a"] }, NOW)
    expect(input).toEqual({
      name: "k",
      permissions: ["a"],
      channelIds: undefined,
      expiresAt: undefined,
    })
  })
})
