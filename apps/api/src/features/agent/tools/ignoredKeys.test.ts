import { contract } from "@openmers/contract"
import { expect, it, vi } from "vitest"
import { z } from "zod"
import { ignoredKeys } from "./ignoredKeys"
import { agentTools, invalidCall, runTool } from "./registry"

it("names what the shop would drop, however deep it stands", async () => {
  const schema = z.object({
    name: z.string().transform((value) => value || undefined),
    rows: z.array(z.object({ id: z.string() })).optional(),
    free: z.record(z.string(), z.unknown()).optional(),
  })
  expect(
    await ignoredKeys(schema, { name: "", rows: [{ id: "a" }], free: { any: { x: 1 } } }),
  ).toBeNull()
  expect(
    await ignoredKeys(schema, { name: "a", rows: [{ id: "a", nick: 1 }], place: "x" }),
  ).toMatch(/"rows.0.nick", "place"; nothing was done. This call takes: name, rows, free/)
  // a wrong input has its own message
  expect(await ignoredKeys(schema, { place: "x" })).toBeNull()
})

it("does not let the assistant take a dropped field for a done change", async () => {
  const tools = agentTools(contract.admin)
  const invoke = vi.fn().mockResolvedValue({})
  const args = JSON.stringify({ phone: "required", nickname: "optional" })
  const result = await runTool(tools, invoke, "checkout_fields_update", args)
  expect(result.ok).toBe(false)
  expect(result.content).toContain("nickname")
  expect(invoke).not.toHaveBeenCalled()
  const tool = tools.find(({ name }) => name === "checkout_fields_update")
  if (!tool) throw new Error("no tool")
  expect((await invalidCall(tool, args))?.content).toContain("nickname")
  expect((await runTool(tools, invoke, tool.name, '{"phone":"required"}')).ok).toBe(true)
})
