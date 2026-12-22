import type { ChatMessage } from "./providers/types"

const INTERRUPTED = JSON.stringify({
  error: {
    code: "INTERRUPTED",
    message:
      "the server stopped during this call; check whether it was carried out before repeating it",
  },
})

/**
 * Every tool call needs an answer before the next message, or the provider refuses the whole history. A
 * process that stopped mid-turn left calls without one; they are answered here, the stored history stays.
 */
export function answerOpenCalls(history: readonly ChatMessage[]): ChatMessage[] {
  const answered = new Set(history.map((m) => (m.role === "tool" ? m.tool_call_id : null)))
  const out: ChatMessage[] = []
  let open: ChatMessage[] = []
  for (const message of history) {
    if (message.role !== "tool") {
      out.push(...open)
      open = []
    }
    out.push(message)
    if (message.role !== "assistant") continue
    open = (message.tool_calls ?? [])
      .filter((call) => !answered.has(call.id))
      .map((call) => ({ role: "tool", tool_call_id: call.id, content: INTERRUPTED }))
  }
  return [...out, ...open]
}
