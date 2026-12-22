import { createServer } from "node:http"
import type { AddressInfo } from "node:net"
import type { Sentence } from "./sentences"

type Request = {
  messages: { role: string; content?: string | null }[]
  tools: { function: { name: string; description: string } }[]
}

/**
 * Stands in for the model with `--check`: opens the area that lists the expected tool, then calls the tool
 * without arguments. It proves that the measurement runs and that every expected tool can be reached.
 */
export async function startFakeModel(sentences: readonly Sentence[]) {
  const server = createServer(async (req, res) => {
    let text = ""
    for await (const chunk of req) text += chunk
    const { messages, tools } = JSON.parse(text) as Request
    const said = messages.findLast((message) => message.role === "user")?.content
    const wanted = sentences.find((sentence) => sentence.says === said)?.tools[0] ?? ""
    const opener = tools.find((tool) => tool.function.name === "tools_open")
    const area = opener?.function.description
      .split("\n")
      .find((line) => line.split(/[:,] /).includes(wanted))
      ?.split(":")[0]
    const loaded = tools.some((tool) => tool.function.name === wanted)
    const call = loaded
      ? { name: wanted, arguments: "{}" }
      : { name: "tools_open", arguments: JSON.stringify({ areas: [area] }) }
    const called = messages.filter((message) => message.role === "tool").length
    const delta =
      called > 1 || (called > 0 && !area)
        ? { content: "done" }
        : { tool_calls: [{ index: 0, id: `call_${messages.length}`, function: call }] }
    res.writeHead(200, { "content-type": "text/event-stream" })
    res.end(`data: ${JSON.stringify({ choices: [{ delta }] })}\n\ndata: [DONE]\n\n`)
  })
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  const { port } = server.address() as AddressInfo
  return { url: `http://127.0.0.1:${port}/v1`, close: () => server.close() }
}
