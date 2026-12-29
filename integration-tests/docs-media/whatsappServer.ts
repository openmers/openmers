import {
  FAKE_KEY,
  fakeWhatsapp,
} from "../../packages/core/src/features/whatsapp/__testing__/fakeServer"
import type { Outside } from "../money/support/outside"

/** A name that exists, so it can be looked up; nothing is sent there. */
export const WHATSAPP_URL = "https://example.com"
export { FAKE_KEY }

/** Puts a WhatsApp server into the outside world of a demo shop; its phone is linked by `state.status`. */
export function withWhatsapp(outside: Outside) {
  const server = fakeWhatsapp()
  const answer = async (request: Request): Promise<Response> => {
    if (!request.url.startsWith(`${WHATSAPP_URL}/api/`)) return outside.answer(request)
    const text = await request.text()
    const path = request.url.slice(`${WHATSAPP_URL}/api`.length)
    const [status, body] = server.answer(request.method, path, text ? JSON.parse(text) : {})
    return Response.json(body, { status })
  }
  return { state: server.state, outside: { ...outside, answer } }
}
