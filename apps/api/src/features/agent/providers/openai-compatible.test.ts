import { describe, expect, it } from "vitest"
import { openAiCompatibleProvider } from "./openai-compatible"
import type { ChatMessage, LlmEvent } from "./types"

function sse(chunks: unknown[]): Response {
  const text = `${chunks.map((c) => `data: ${JSON.stringify(c)}\n\n`).join("")}data: [DONE]\n\n`
  // Split mid-line to prove the parser buffers partial lines.
  const bytes = new TextEncoder().encode(text)
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(bytes.slice(0, 37))
      controller.enqueue(bytes.slice(37))
      controller.close()
    },
  })
  return new Response(body, { headers: { "content-type": "text/event-stream" } })
}

const delta = (d: unknown) => ({ choices: [{ delta: d }] })

async function collect(stream: AsyncIterable<LlmEvent>): Promise<LlmEvent[]> {
  const out: LlmEvent[] = []
  for await (const e of stream) out.push(e)
  return out
}

describe("openai-compatible provider", () => {
  it("gives up on a model that falls silent, before or during its answer", async () => {
    const until = (signal?: AbortSignal | null) =>
      new Promise<never>((_, reject) => {
        signal?.addEventListener("abort", () => reject(signal.reason))
      })
    const ask = (fetch: typeof globalThis.fetch) =>
      collect(
        openAiCompatibleProvider({ baseUrl: "http://llm", model: "m", idleMs: 20, fetch }).stream({
          system: "s",
          messages: [],
          tools: [],
          effort: "low",
        }),
      )
    await expect(ask((_url, init) => until(init?.signal))).rejects.toThrow("sent nothing")
    await expect(
      ask(async (_url, init) => {
        const body = new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(new TextEncoder().encode(": hi\n\n"))
            until(init?.signal).catch((error) => controller.error(error))
          },
        })
        return new Response(body)
      }),
    ).rejects.toThrow("sent nothing")
  })

  it("assembles a streamed tool call and keeps reasoning_content", async () => {
    const bodies: Record<string, unknown>[] = []
    const fakeFetch = (async (_url: string, init?: RequestInit) => {
      bodies.push(JSON.parse(String(init?.body)))
      return sse([
        delta({ reasoning_content: "Need the " }),
        delta({ reasoning_content: "list." }),
        delta({
          tool_calls: [
            { index: 0, id: "call_1", function: { name: "products_list", arguments: "" } },
          ],
        }),
        delta({ tool_calls: [{ index: 0, function: { arguments: '{"limit":' } }] }),
        delta({ tool_calls: [{ index: 0, function: { arguments: "5}" } }] }),
        { choices: [], usage: { prompt_tokens: 10 } },
      ])
    }) as typeof fetch
    const provider = openAiCompatibleProvider({
      baseUrl: "http://llm.test/v1/",
      apiKey: "k",
      model: "m",
      fetch: fakeFetch,
    })
    const history: ChatMessage[] = [
      { role: "user", content: "hi" },
      { role: "assistant", content: "hello", reasoning_content: "earlier thought" },
      { role: "user", content: "list products" },
    ]
    const events = await collect(
      provider.stream({ system: "sys", messages: history, tools: [], effort: "high" }),
    )
    expect(events.filter((e) => e.type === "reasoning").map((e) => e.delta)).toEqual([
      "Need the ",
      "list.",
    ])
    expect(events.at(-1)).toEqual({
      type: "done",
      message: {
        role: "assistant",
        content: null,
        reasoning_content: "Need the list.",
        tool_calls: [
          {
            id: "call_1",
            type: "function",
            function: { name: "products_list", arguments: '{"limit":5}' },
          },
        ],
      },
      usage: { prompt_tokens: 10 },
    })

    const body = bodies[0] ?? {}
    expect(body).toMatchObject({ model: "m", stream: true, reasoning_effort: "high" })
    expect(body).not.toHaveProperty("temperature")
    expect(body).not.toHaveProperty("presence_penalty")
    expect(body).not.toHaveProperty("tools")
    // Earlier reasoning goes back verbatim, after the system prompt.
    expect(body.messages).toEqual([{ role: "system", content: "sys" }, ...history])
  })

  it("marks a reply cut at the output limit and drops its half-written tool call", async () => {
    const half = { index: 0, id: "c1", function: { name: "products_list", arguments: '{"li' } }
    const provider = openAiCompatibleProvider({
      baseUrl: "http://llm.test/v1",
      model: "m",
      fetch: (async () =>
        sse([
          delta({ content: "Part" }),
          delta({ tool_calls: [half] }),
          { choices: [{ delta: {}, finish_reason: "length" }] },
        ])) as unknown as typeof fetch,
    })
    const events = await collect(
      provider.stream({ system: "s", messages: [], tools: [], effort: "high" }),
    )
    expect(events.at(-1)).toEqual({
      type: "done",
      message: { role: "assistant", content: "Part" },
      usage: undefined,
      truncated: true,
    })
  })

  it("skips malformed SSE data chunks", async () => {
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(
          new TextEncoder().encode(
            'data: {bad json}\ndata: {"choices":[{"delta":{"content":"ok"}}]}\ndata: [DONE]\n\n',
          ),
        )
        controller.close()
      },
    })
    const provider = openAiCompatibleProvider({
      baseUrl: "http://llm.test/v1",
      model: "m",
      fetch: (async () =>
        new Response(body, { headers: { "content-type": "text/event-stream" } })) as typeof fetch,
    })
    const events = await collect(
      provider.stream({ system: "s", messages: [], tools: [], effort: "low" }),
    )
    expect(events).toEqual([
      { type: "text", delta: "ok" },
      {
        type: "done",
        message: { role: "assistant", content: "ok" },
        usage: undefined,
      },
    ])
  })

  it("throws on an error status", async () => {
    const provider = openAiCompatibleProvider({
      baseUrl: "http://llm.test/v1",
      model: "m",
      fetch: (async () => new Response("bad", { status: 400 })) as unknown as typeof fetch,
    })
    await expect(
      collect(provider.stream({ system: "s", messages: [], tools: [], effort: "low" })),
    ).rejects.toThrow(/400/)
  })
})
