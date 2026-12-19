import { afterEach, describe, expect, it, vi } from "vitest"
import { agentRpc } from "./apiRpcAgent"

afterEach(() => vi.unstubAllGlobals())

const streamOf = (text: string) =>
  new Response(
    new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(text))
        controller.close()
      },
    }),
    { status: 200, headers: { "content-type": "text/event-stream" } },
  )

describe("agentRpc.events", () => {
  it("skips malformed SSE data frames and yields valid events", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        streamOf(
          'data: {"type":"step"}\n\ndata: not-json\n\ndata:{"type":"done","status":"idle"}\n\n',
        ),
      ),
    )
    const events = []
    for await (const event of agentRpc.agent.events("ags_1")) events.push(event)
    expect(events).toEqual([{ type: "step" }, { type: "done", status: "idle" }])
  })
})
