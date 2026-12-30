import { FAKE_KEYS, fakeMeta } from "../../packages/core/src/features/whatsapp/__testing__/fakeMeta"
import { GRAPH_URL } from "../../packages/core/src/features/whatsapp/graph"
import type { Outside } from "../money/support/outside"

export { FAKE_KEYS }

/** Puts Meta with a WhatsApp number into the outside world of a demo shop. */
export function withWhatsapp(outside: Outside) {
  const meta = fakeMeta()
  const answer = async (request: Request): Promise<Response> => {
    if (!request.url.startsWith(GRAPH_URL)) return outside.answer(request)
    const key = (request.headers.get("authorization") ?? "").replace(/^(Bearer|OAuth) /, "")
    const json = request.headers.get("content-type") === "application/json"
    const path = request.url.slice(GRAPH_URL.length)
    const sent = json ? await request.json() : {}
    const [status, body] = meta.answer(request.method, path, key, sent as Record<string, unknown>)
    return Response.json(body, { status })
  }
  return { state: meta.state, outside: { ...outside, answer } }
}
