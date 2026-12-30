import type { AppRecord } from "@openmers/app"
import { openShop, type ServiceAnswer, type ServiceRequest } from "@openmers/app/testing"
import { describe, expect, it } from "vitest"
import type { State } from "../functions/state"
import { masked, toE164 } from "../lib/number"
import type { LogEntry } from "../lib/types"

type Shop = Awaited<ReturnType<typeof openShop>>
const TO = "+905551112233"
const message = (id: string, more = {}) => ({ id, to: TO, text: "Merhaba", kind: "info", ...more })
const log = (shop: Shop) => shop.admin<AppRecord<LogEntry>[]>("log")

/** İleti Merkezi with one sender name; `send` answers a message. */
async function withIletimerkezi(shop: Shop, send: () => object = () => ({ order: { id: 77 } })) {
  const sent: object[] = []
  await shop.service("api.iletimerkezi.com", ({ url, body }) => {
    const { request } = JSON.parse(body ?? "{}")
    expect(request.authentication.key).toBe("fake-ILETIMERKEZI_KEY")
    const answers: Record<string, () => object> = {
      "get-sender": () => ({ senders: { sender: ["DUKKAN"] } }),
      "get-balance": () => ({ balance: { amount: "10", sms: "250" } }),
      "get-report": () => ({ order: { id: 77, status: 114, message: [{ status: 111 }] } }),
      "send-sms": () => {
        sent.push(request.order)
        return send()
      },
    }
    const answer = answers[new URL(url).pathname.split("/")[2] ?? ""]?.() ?? {}
    return { body: { response: { status: { code: 200, message: "" }, ...answer } } }
  })
  return sent
}

const start = (shop: Shop, more = {}) =>
  shop.admin("save", { provider: "iletimerkezi", sender: "DUKKAN", audience: "consumer", ...more })

describe("setup", () => {
  it("shows the account and takes only an approved sender name", async () => {
    const shop = await openShop()
    expect((await shop.admin<State>("state")).accounts.map(({ hasKeys }) => hasKeys)).toEqual([
      false,
      false,
    ])
    await withIletimerkezi(shop)
    const [account] = (await shop.admin<State>("state")).accounts
    expect(account).toMatchObject({ hasKeys: true, senders: ["DUKKAN"], balance: "250 SMS" })

    await expect(start(shop, { sender: "OTHER" })).rejects.toThrow("not approved this sender name")
    await start(shop)
    expect(await shop.admin("state")).toMatchObject({ settings: { sender: "DUKKAN" } })
    await shop.admin("save", null)
    await expect(shop.unattended("send", message("a"))).rejects.toThrow("not set up")
  })

  it("says what is wrong with the keys", async () => {
    const shop = await openShop()
    await shop.service("api.netgsm.com.tr", () => ({ status: 406, body: { code: "30" } }))
    const [, account] = (await shop.admin<State>("state")).accounts
    expect(account).toMatchObject({ hasKeys: true, problem: expect.stringContaining("API access") })
  })
})

describe("İleti Merkezi", () => {
  it("sends a message once and learns that it arrived", async () => {
    const shop = await openShop()
    const sent = await withIletimerkezi(shop)
    await start(shop)
    expect(await shop.unattended("send", message("a"))).toEqual({ id: "77" })
    expect(await shop.unattended("send", message("a"))).toEqual({ id: "77" })
    expect(sent).toEqual([
      expect.objectContaining({
        sender: "DUKKAN",
        iys: "0",
        message: { text: "Merhaba", receipents: { number: ["5551112233"] } },
      }),
    ])
    expect(await log(shop)).toMatchObject([{ data: { state: "waiting", to: masked(TO) } }])
    await shop.unattended("reports")
    expect(await log(shop)).toMatchObject([{ data: { state: "delivered" } }])
  })

  it("has advertising checked in İYS, but not for numbers elsewhere", async () => {
    const shop = await openShop()
    const sent = await withIletimerkezi(shop)
    await start(shop, { audience: "business" })
    await shop.unattended("send", message("a", { kind: "marketing" }))
    await shop.unattended("send", message("b", { kind: "marketing", to: "+491511234567" }))
    expect(sent).toMatchObject([{ iys: "1", iysList: "TACIR" }, { iys: "0" }])
  })

  it.each([
    [452, { refused: "This number cannot get the message." }],
    [451, { id: "" }],
  ])("does not try code %i again", async (code, answer) => {
    const shop = await openShop()
    await withIletimerkezi(shop, () => ({ status: { code } }))
    await start(shop)
    expect(await shop.unattended("send", message("a"))).toEqual(answer)
  })

  it("fails without credit, so that the shop tries again", async () => {
    const shop = await openShop()
    await withIletimerkezi(shop, () => ({ status: { code: "402" } }))
    await start(shop)
    await expect(shop.unattended("send", message("a"))).rejects.toThrow("no credit left")
    await expect(shop.admin("test", "0555 111 22 33")).rejects.toThrow("no credit left")
    await expect(shop.admin("test", "call me")).rejects.toThrow("mobile number")
  })
})

it("sends through Netgsm with the right alphabet and İYS code", async () => {
  const shop = await openShop()
  const sent: Record<string, unknown>[] = []
  const answer = ({ url, headers, body }: ServiceRequest): ServiceAnswer => {
    const { pathname } = new URL(url)
    if (pathname === "/balance") return { body: { code: "60" } }
    expect(headers.authorization).toBe(`Basic ${btoa("fake-NETGSM_USER:fake-NETGSM_PASSWORD")}`)
    if (pathname.endsWith("msgheader")) return { body: { code: "00", msgheaders: ["DUKKAN"] } }
    sent.push(JSON.parse(body ?? "{}"))
    return { body: { code: "00", jobid: "job-1", description: "queued" } }
  }
  await shop.service("api.netgsm.com.tr", answer)
  await start(shop, { provider: "netgsm" })
  expect(await shop.unattended("send", message("a"))).toEqual({ id: "job-1" })
  await shop.unattended("send", message("b", { text: "Siparişiniz yolda", kind: "marketing" }))
  await shop.unattended("send", message("c", { text: "مرحبا", to: "+491511234567" }))
  expect(sent).toMatchObject([
    { encoding: "UTF-8", iysfilter: "0", messages: [{ no: "5551112233", msg: "Merhaba" }] },
    { encoding: "TR", iysfilter: "11" },
    { encoding: "UNICODE", iysfilter: "0", messages: [{ no: "00491511234567" }] },
  ])
})

it.each([
  ["0555 111 22 33", TO],
  ["5551112233", TO],
  ["0049 151 1234567", "+491511234567"],
  ["0212 111 22 33", null],
  ["hello", null],
])("reads %s", (typed, number) => {
  expect(toE164(typed)).toBe(number)
})
