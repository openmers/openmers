import { describe, expect, it } from "vitest"
import { AGENT_TEMPLATES } from "./templates"
import { isKnownAgentTool } from "./toolNames"
import { AGENT_CATEGORIES, AGENT_INSTRUCTIONS_MAX, AGENT_NAME_MAX } from "./types"

describe("agent templates", () => {
  it("provides 12 unique templates with valid fields and trigger defaults", () => {
    expect(AGENT_TEMPLATES).toHaveLength(12)
    expect(new Set(AGENT_TEMPLATES.map((template) => template.key)).size).toBe(12)
    for (const template of AGENT_TEMPLATES) {
      expect(template.name.length).toBeGreaterThan(0)
      expect(template.name.length).toBeLessThanOrEqual(AGENT_NAME_MAX)
      expect(template.description.trim().length).toBeGreaterThan(0)
      expect(AGENT_CATEGORIES).toContain(template.category)
      expect(template.instructions.trim().length).toBeGreaterThan(0)
      expect(template.instructions.length).toBeLessThanOrEqual(AGENT_INSTRUCTIONS_MAX)
      if (template.triggerKind === "schedule") {
        expect(template.cron?.split(/\s+/)).toHaveLength(5)
        expect(template.event).toBeNull()
      } else if (template.triggerKind === "event") {
        expect(template.event).toBeTruthy()
        expect(template.cron).toBeNull()
      } else {
        expect(template.cron).toBeNull()
        expect(template.event).toBeNull()
      }
      expect(template.allowedTools.length).toBeGreaterThan(0)
      expect(new Set(template.allowedTools).size).toBe(template.allowedTools.length)
      for (const tool of template.allowedTools) {
        expect(isKnownAgentTool(tool), `${template.key}: ${tool}`).toBe(true)
      }
    }
  })
})
