import type { Outside } from "../money/support/outside"

const URL_START = "https://api.iletimerkezi.com/v1/"

const ANSWERS: Record<string, object> = {
  "get-sender": { senders: { sender: ["MAGAZA", "KAMPANYA"] } },
  "get-balance": { balance: { amount: "48.20", sms: "964" } },
  "get-report": { order: { id: 501, status: 114, message: [{ status: 111 }] } },
  "send-sms": { order: { id: 501 } },
}

/** Puts an İleti Merkezi account into the outside world of a demo shop. */
export function withSms(outside: Outside): Outside {
  const answer = async (request: Request): Promise<Response> => {
    if (!request.url.startsWith(URL_START)) return outside.answer(request)
    const call = request.url.slice(URL_START.length).split("/")[0] ?? ""
    const status = { code: 200, message: "OK" }
    return Response.json({ response: { status, ...ANSWERS[call] } })
  }
  return { ...outside, answer }
}
