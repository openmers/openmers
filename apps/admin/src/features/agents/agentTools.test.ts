import { describe, expect, it } from "vitest"
import { AGENT_TOOL_OPTIONS } from "./agentTools"

describe("AGENT_TOOL_OPTIONS", () => {
  it("lists every agent tool once, sorted by name", () => {
    expect(AGENT_TOOL_OPTIONS.length).toBeGreaterThan(0)
    expect(new Set(AGENT_TOOL_OPTIONS).size).toBe(AGENT_TOOL_OPTIONS.length)
    const sorted = [...AGENT_TOOL_OPTIONS].sort((a, b) => a.localeCompare(b))
    expect(AGENT_TOOL_OPTIONS).toEqual(sorted)
  })
})
