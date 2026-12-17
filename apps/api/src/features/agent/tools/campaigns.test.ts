import { admin } from "@openmers/contract"
import { describe, expect, it } from "vitest"
import { enforceDraft } from "./draft"
import { agentTools, runTool } from "./registry"

const tools = agentTools(admin)

describe("campaign agent tools", () => {
  it("exposes campaigns CRUD and marks queue as approval-gated", () => {
    const byName = new Map(tools.map((tool) => [tool.name, tool]))
    for (const name of [
      "campaigns_list",
      "campaigns_get",
      "campaigns_create",
      "campaigns_update",
      "campaigns_delete",
      "campaigns_duplicate",
      "campaigns_preview",
      "campaigns_queue",
    ]) {
      expect(byName.has(name), name).toBe(true)
    }
    expect(byName.get("campaigns_create")?.risk).toBe("write")
    expect(byName.get("campaigns_update")?.risk).toBe("write")
    expect(byName.get("campaigns_duplicate")?.risk).toBe("write")
    expect(byName.get("campaigns_delete")?.risk).toBe("destructive")
    expect(byName.get("campaigns_queue")?.risk).toBe("destructive")
    expect(byName.get("campaigns_preview")?.risk).toBe("read")
  })

  it("requires publish permission for queueing and refuses risky auto-run", async () => {
    expect(enforceDraft("campaigns_queue", { publicId: "cmp_x" })).toEqual({
      error: "PUBLISH_FORBIDDEN",
    })
    expect(enforceDraft("campaigns_queue", { publicId: "cmp_x" }, true)).toEqual({
      input: { publicId: "cmp_x" },
    })
    const invoke = async () => ({ ok: true })
    await expect(runTool(tools, invoke, "campaigns_queue", '{"publicId":"cmp_x"}')).rejects.toThrow(
      /needs user approval/,
    )
  })
})
