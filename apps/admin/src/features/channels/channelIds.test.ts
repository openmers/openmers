import { describe, expect, it } from "vitest"
import { sameChannels } from "./channelIds"

describe("sameChannels", () => {
  it("ignores order", () => {
    expect(sameChannels(["1", "2"], ["2", "1"])).toBe(true)
    expect(sameChannels([], [])).toBe(true)
  })

  it("counts duplicates", () => {
    expect(sameChannels(["1", "1"], ["1", "2"])).toBe(false)
    expect(sameChannels(["1", "2"], ["1", "1"])).toBe(false)
  })

  it("differs on length or members", () => {
    expect(sameChannels(["1"], ["1", "2"])).toBe(false)
    expect(sameChannels(["1", "3"], ["1", "2"])).toBe(false)
  })
})
