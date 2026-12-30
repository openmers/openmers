import type { AppStore } from "@openmers/app"
import { localNumber } from "./number"
import type { Delivery, Provider } from "./types"
import { say } from "./words"

// https://www.netgsm.com.tr/dokuman

const NAME = "Netgsm"
const HOST = "https://api.netgsm.com.tr"

type Answer = {
  code?: string
  jobid?: string | null
  jobs?: { jobid: string; status: number }[] | null
  msgheaders?: string[] | null
  balance?: { amount: number | string; balance_name: string }[]
}

async function ask(store: AppStore, path: string, body?: object) {
  const answer = await store("fetch", {
    method: body ? "POST" : "GET",
    url: `${HOST}${path}`,
    headers: { authorization: "Basic {{base64:NETGSM_USER:NETGSM_PASSWORD}}" },
    body,
  })
  let response: Answer = {}
  try {
    response = JSON.parse(answer.text) ?? {}
  } catch {
    // the status says enough
  }
  return { code: response.code ?? (answer.status === 200 ? "00" : String(answer.status)), response }
}

const trouble = (store: AppStore, code: string) => {
  if (code === "30" || code === "401") return say(store, "login", { name: NAME })
  if (code === "40") return say(store, "sender", { name: NAME })
  if (code === "50" || code === "51") return say(store, "iys", { name: NAME })
  if (code === "80" || code === "85") return say(store, "busy", { name: NAME })
  return say(store, "other", { name: NAME, code })
}

/** GSM letters go as they are, the Turkish ones need their own table, everything else needs Unicode. */
function encodingOf(text: string): "UTF-8" | "TR" | "UNICODE" {
  const plain = /^[\n\r\x20-\x5f\x61-\x7e£¥èéùìòÇØøÅåÆæßÉ¤¡ÄÖÑÜ§¿äöñüà€]*$/
  if (plain.test(text)) return "UTF-8"
  return plain.test(text.replace(/[çğışĞİŞ]/g, "")) ? "TR" : "UNICODE"
}

/** 0 still waits, 1 arrived; every other number is a reason why it did not. */
const deliveryOf = (status: number): Delivery =>
  status === 0 ? "waiting" : status === 1 ? "delivered" : "failed"

export const netgsm: Provider = {
  id: "netgsm",
  name: NAME,
  keys: ["NETGSM_USER", "NETGSM_PASSWORD"],
  async senders(store) {
    const { code, response } = await ask(store, "/sms/rest/v2/msgheader")
    if (code !== "00") throw new Error(await trouble(store, code))
    return response.msgheaders ?? []
  },
  async balance(store) {
    const { code, response } = await ask(store, "/balance", {
      usercode: "{{NETGSM_USER}}",
      password: "{{NETGSM_PASSWORD}}",
      stip: 3,
    })
    // 60: no package and no credit
    if (code === "60") return "0"
    if (code !== "00") throw new Error(await trouble(store, code))
    const left = [response.balance ?? []].flat()
    return left.map(({ amount, balance_name }) => `${amount} ${balance_name}`).join(", ")
  },
  async send(store, { id, to, text, kind }, { sender, audience }) {
    const local = localNumber(to)
    // İYS keeps the consents of numbers in Türkiye
    const checked = kind === "marketing" && local !== null
    const { code, response } = await ask(store, "/sms/rest/v2/send", {
      msgheader: sender,
      messages: [{ msg: text, no: local ?? to.replace("+", "00") }],
      encoding: encodingOf(text),
      iysfilter: checked ? (audience === "business" ? "12" : "11") : "0",
      appname: "Openmers",
      referansID: id,
    })
    if (response.jobid) return { id: response.jobid }
    if (code === "20") return { refused: await say(store, "text") }
    if (code === "70") return { refused: await say(store, "number") }
    throw new Error(await trouble(store, code))
  },
  async reports(store, refs) {
    const { response } = await ask(store, "/sms/rest/v2/report", { jobids: refs })
    return new Map((response.jobs ?? []).map((job) => [job.jobid, deliveryOf(job.status)]))
  },
}
