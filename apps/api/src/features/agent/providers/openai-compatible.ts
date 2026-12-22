import {
  type ChatMessage,
  LlmError,
  type LlmEvent,
  type LlmProvider,
  type LlmRequest,
  type ToolCall,
} from "./types"

export type OpenAiCompatibleOptions = {
  /** e.g. `http://localhost:20128/v1` (local router) or the provider's own API origin. */
  baseUrl: string
  apiKey?: string
  model: string
  fetch?: typeof fetch
  /** Longest silence, before the answer or inside it (default 2 min). */
  idleMs?: number
}

type Delta = {
  content?: string | null
  reasoning_content?: string | null
  tool_calls?: { index: number; id?: string; function?: { name?: string; arguments?: string } }[]
}
type Chunk = {
  choices?: { delta?: Delta; finish_reason?: string | null }[]
  usage?: unknown
}

/** Server-sent events → parsed `data:` payloads, ending at `[DONE]` or end of stream. */
async function* sseData(
  body: ReadableStream<Uint8Array>,
  heard: () => void,
): AsyncGenerator<Chunk> {
  const decoder = new TextDecoder()
  let buffer = ""
  for await (const bytes of body) {
    heard()
    buffer += decoder.decode(bytes, { stream: true })
    let newline = buffer.indexOf("\n")
    while (newline !== -1) {
      const line = buffer.slice(0, newline).trim()
      buffer = buffer.slice(newline + 1)
      newline = buffer.indexOf("\n")
      if (!line.startsWith("data:")) continue
      const data = line.slice(5).trim()
      if (data === "[DONE]") return
      let chunk: unknown
      try {
        chunk = JSON.parse(data)
      } catch {
        continue
      }
      if (!chunk || typeof chunk !== "object" || Array.isArray(chunk)) continue
      yield chunk as Chunk
    }
  }
}

/**
 * Streaming Chat Completions with tools over plain `fetch`. Sends no temperature/penalties (ignored by the
 * target models) and returns the assistant message with its `reasoning_content`, which must be sent back
 * verbatim on later turns or tool requests fail.
 */
export function openAiCompatibleProvider(opts: OpenAiCompatibleOptions): LlmProvider {
  const doFetch = opts.fetch ?? globalThis.fetch
  const url = `${opts.baseUrl.replace(/\/+$/, "")}/chat/completions`
  return {
    id: "openai-compatible",
    model: opts.model,
    async *stream(req: LlmRequest): AsyncGenerator<LlmEvent> {
      const messages: ({ role: "system"; content: string } | ChatMessage)[] = [
        { role: "system", content: req.system },
        ...req.messages,
      ]
      const silence = new AbortController()
      const idleMs = opts.idleMs ?? 120_000
      const giveUp = () => silence.abort(new Error(`LLM sent nothing for ${idleMs / 1000} s`))
      let timer = setTimeout(giveUp, idleMs)
      const heard = () => {
        clearTimeout(timer)
        timer = setTimeout(giveUp, idleMs)
      }
      try {
        const res = await doFetch(url, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            ...(opts.apiKey ? { authorization: `Bearer ${opts.apiKey}` } : {}),
          },
          body: JSON.stringify({
            model: req.model ?? opts.model,
            messages,
            ...(req.tools.length ? { tools: req.tools } : {}),
            reasoning_effort: req.effort,
            stream: true,
            stream_options: { include_usage: true },
          }),
          signal: req.signal ? AbortSignal.any([req.signal, silence.signal]) : silence.signal,
        })
        if (!res.ok || !res.body) {
          const text = await res.text().catch(() => "")
          throw new LlmError(
            res.status,
            `LLM request failed (${res.status}): ${text.slice(0, 300)}`,
          )
        }
        let content = ""
        let reasoning = ""
        let usage: unknown
        let truncated = false
        const calls: ToolCall[] = []
        for await (const chunk of sseData(res.body, heard)) {
          if (chunk.usage) usage = chunk.usage
          const choice = chunk.choices?.[0]
          if (choice?.finish_reason === "length") truncated = true
          const delta = choice?.delta
          if (!delta) continue
          if (delta.reasoning_content) {
            reasoning += delta.reasoning_content
            yield { type: "reasoning", delta: delta.reasoning_content }
          }
          if (delta.content) {
            content += delta.content
            yield { type: "text", delta: delta.content }
          }
          for (const part of delta.tool_calls ?? []) {
            const call = calls[part.index] ?? {
              id: "",
              type: "function",
              function: { name: "", arguments: "" },
            }
            calls[part.index] = call
            if (part.id) call.id = part.id
            if (part.function?.name) call.function.name += part.function.name
            if (part.function?.arguments) call.function.arguments += part.function.arguments
          }
        }
        const toolCalls = truncated ? [] : calls.filter(Boolean)
        yield {
          type: "done",
          message: {
            role: "assistant",
            content: content || null,
            ...(reasoning ? { reasoning_content: reasoning } : {}),
            ...(toolCalls.length ? { tool_calls: toolCalls } : {}),
          },
          usage,
          ...(truncated ? { truncated } : {}),
        }
      } finally {
        clearTimeout(timer)
      }
    },
  }
}
