import { expect, it } from "vitest"
import { answerOpenCalls } from "./history"
import type { ChatMessage } from "./providers/types"

const call = (id: string) => ({
  id,
  type: "function" as const,
  function: { name: "x", arguments: "{}" },
})

it("answers calls that a stopped process left open, right after their turn", () => {
  const user: ChatMessage = { role: "user", content: "again" }
  const turn: ChatMessage = { role: "assistant", content: null, tool_calls: [call("a"), call("b")] }
  const answer: ChatMessage = { role: "tool", tool_call_id: "a", content: "1" }
  const out = answerOpenCalls([turn, answer, user])
  expect(out.map((m) => (m.role === "tool" ? m.tool_call_id : m.role))).toEqual([
    "assistant",
    "a",
    "b",
    "user",
  ])
  expect(JSON.stringify(out[2])).toContain("INTERRUPTED")
  expect(answerOpenCalls([turn]).map((m) => m.role)).toEqual(["assistant", "tool", "tool"])
  const complete = [turn, answer, { ...answer, tool_call_id: "b" }, user]
  expect(answerOpenCalls(complete)).toEqual(complete)
})
