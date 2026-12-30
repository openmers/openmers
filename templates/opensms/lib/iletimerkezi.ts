import type { AppStore } from "@openmers/app"
import { localNumber } from "./number"
import type { Delivery, Provider } from "./types"
import { say } from "./words"

// https://www.toplusmsapi.com

const NAME = "İleti Merkezi"

type Answer = {
  status?: { code: string | number }
  order?: { id?: string | number; message?: { status: number }[] }
  senders?: { sender?: string[] | string }
  balance?: { sms?: string | number }
}

async function ask(store: AppStore, path: string, input: object = {}) {
  const answer = await store("fetch", {
    method: "POST",
    url: `https://api.iletimerkezi.com/v1/${path}/json`,
    body: {
      request: {
        authentication: { key: "{{ILETIMERKEZI_KEY}}", hash: "{{ILETIMERKEZI_HASH}}" },
        ...input,
      },
    },
  })
  let response: Answer = {}
  try {
    response = JSON.parse(answer.text).response ?? {}
  } catch {
    // the status says enough
  }
  return { code: Number(response.status?.code ?? answer.status), response }
}

/** The sentence for an answer that is about the account or the service, not about one message. */
const trouble = (store: AppStore, code: number) => {
  if (code === 401) return say(store, "login", { name: NAME })
  if (code === 402) return say(store, "credit", { name: NAME })
  if (code === 450 || code === 460) return say(store, "sender", { name: NAME })
  if (code >= 468 && code <= 470) return say(store, "iys", { name: NAME })
  if (code === 503) return say(store, "busy", { name: NAME })
  return say(store, "other", { name: NAME, code: String(code) })
}

async function need(store: AppStore, path: string) {
  const { code, response } = await ask(store, path)
  if (code !== 200) throw new Error(await trouble(store, code))
  return response
}

const DELIVERY: Record<number, Delivery> = { 111: "delivered", 112: "failed" }

export const iletimerkezi: Provider = {
  id: "iletimerkezi",
  name: NAME,
  keys: ["ILETIMERKEZI_KEY", "ILETIMERKEZI_HASH"],
  async senders(store) {
    const { senders } = await need(store, "get-sender")
    return [senders?.sender ?? []].flat()
  },
  async balance(store) {
    const { balance } = await need(store, "get-balance")
    return `${balance?.sms ?? 0} SMS`
  },
  async send(store, { to, text, kind }, { sender, audience }) {
    const local = localNumber(to)
    // İYS keeps the consents of numbers in Türkiye
    const checked = kind === "marketing" && local !== null
    const { code, response } = await ask(store, "send-sms", {
      order: {
        sender,
        sendDateTime: [],
        iys: checked ? "1" : "0",
        iysList: audience === "business" ? "TACIR" : "BIREYSEL",
        // the spelling is theirs
        message: { text, receipents: { number: [local ?? to] } },
      },
    })
    if (code === 200 && response.order?.id !== undefined) return { id: String(response.order.id) }
    // the same text to the same number within ten minutes: an earlier try did arrive
    if (code === 451) return { id: "" }
    if (code === 452) return { refused: await say(store, "number") }
    if (code === 453 || code === 454) return { refused: await say(store, "text") }
    throw new Error(await trouble(store, code))
  },
  async reports(store, refs) {
    const found = await Promise.all(
      refs.map(async (id) => {
        const { response } = await ask(store, "get-report", { order: { id, page: 1, rowCount: 1 } })
        const status = response.order?.message?.[0]?.status
        return [id, DELIVERY[Number(status)] ?? "waiting"] as const
      }),
    )
    return new Map(found)
  },
}
