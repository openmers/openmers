import {
  createNotifyHandlers,
  type EmailMessage,
  parseManifest,
  queueAppMessage,
  runOutboxOnce,
  type StoreAppCode,
} from "@openmers/core"
import { afterEach, expect, it } from "vitest"
import { commerceHarness, NOW, signedIn } from "../../shop/checkout/testHarness"
import { toBuyer } from "./toBuyer"

const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})

const manifest = (buyers: object) => parseManifest(JSON.stringify({ name: "Licences", buyers }), [])
const BOTH = manifest({ orderInfo: true, mail: true })
const INFO = [{ label: { en: "Licence", tr: "Lisans" }, value: "LIC-1" }]

async function setup() {
  const h = await commerceHarness(closers)
  const jane = await signedIn(h, "jane@example.com")
  await jane.call("shop/cart/addLine", { variant: h.variant, quantity: 1 })
  const headers = { "idempotency-key": "to-buyer-1" }
  const placed = await jane.call("shop/checkout/reserve", { paymentMethod: "cod" }, headers)
  const order = placed.json.order.id as string
  const shop = {
    platform: h.platform,
    now: NOW,
    channel: {
      id: h.one<number>("SELECT channel_id FROM orders"),
      defaultLang: "en",
      defaultCurrency: "USD",
      timezone: "UTC",
    },
  }
  const say = (call: string, input: unknown, app: Partial<StoreAppCode> = {}) =>
    toBuyer({ key: "licences", draftId: 0, manifest: BOTH, ...app }, shop, call, input)
  const sent: EmailMessage[] = []
  const deliver = async () => {
    const email = {
      send: async (message: EmailMessage) => ({ providerId: `p-${sent.push(message)}` }),
    }
    for (let turn = 0; turn < 3; turn += 1) {
      await runOutboxOnce(h.platform, createNotifyHandlers({ email }), { now: NOW + turn })
    }
    return sent
  }
  return { h, jane, order, say, deliver }
}

it("writes lines on an order that its buyer sees, beside those of others", async () => {
  const { h, jane, order, say, deliver } = await setup()
  await say("orderInfo.put", { order, info: INFO })
  await say("orderInfo.put", { order, info: [{ label: "Gate", value: "7" }] }, { key: "pickup" })
  await say("orderInfo.put", { order, info: [{ label: "Licence", value: "LIC-2" }] })
  const seen = (await jane.call("shop/orders/get", { id: order })).json.order
  expect(seen.info).toEqual([
    { label: "Licence", value: "LIC-2" },
    { label: "Gate", value: "7" },
  ])
  // the confirmation had not gone out yet
  const mail = (await deliver()).find(({ text }) => text.includes("LIC-2"))
  expect(mail?.html).toContain("<strong>Gate</strong>: 7")

  await say("orderInfo.put", { order, info: [] })
  expect(JSON.parse(h.one("SELECT custom_fields FROM orders"))).toEqual({
    info: { pickup: [{ label: "Gate", value: "7" }] },
  })
  await expect(say("orderInfo.put", { order: "ord_none", info: INFO })).rejects.toThrow("no order")
})

it("mails the buyer of an order or a customer, once for a key", async () => {
  const { h, order, say, deliver } = await setup()
  const mail = { key: "ready:1", subject: { en: "Ready", tr: "Hazır" }, text: "One\n\n<b>Two</b>" }
  await say("mail.send", { ...mail, order })
  await say("mail.send", { ...mail, order })
  const customer = h.one<string>("SELECT public_id FROM customers")
  await say("mail.send", { ...mail, key: "ready:2", customer })
  const sent = (await deliver()).filter(({ subject }) => subject === "Ready")
  expect(sent.map(({ to }) => to)).toEqual(["jane@example.com", "jane@example.com"])
  expect(sent[0]?.html).toContain("<p>One</p><p>&lt;b&gt;Two&lt;/b&gt;</p>")

  const to = { ...mail, customer: "eve@example.com" }
  await expect(say("mail.send", to)).rejects.toThrow("no such buyer")
  await expect(say("mail.send", mail)).rejects.toThrow("either an order or a customer")
})

it("needs the manifest's word, and a draft only shows what it would say", async () => {
  const { h, order, say } = await setup()
  const mail = { key: "a", order, subject: "Ready", text: "Come" }
  for (const [call, input] of [
    ["orderInfo.put", { order, info: INFO }],
    ["mail.send", mail],
  ] as const) {
    await expect(say(call, input, { manifest: manifest({}) })).rejects.toThrow(/app\.json needs/)
  }
  const before = h.one<number>("SELECT count(*) FROM outbox")
  expect(await say("mail.send", mail, { draftId: 3 })).toEqual({
    queued: false,
    draft: true,
    subject: "Ready",
    body: "Come",
  })
  expect(await say("orderInfo.put", { order, info: INFO }, { draftId: 3 })).toMatchObject({
    saved: false,
    lines: [{ label: "Licence", value: "LIC-1" }],
  })
  expect(h.one("SELECT count(*) FROM outbox")).toBe(before)
  expect(h.one("SELECT custom_fields FROM orders")).toBeNull()
})

it("gives store credit once for a key, within the reviewed daily limit", async () => {
  const { h, say } = await setup()
  const rights = { manifest: manifest({ credit: { dailyMax: 1000 } }) }
  const customer = h.one<string>("SELECT public_id FROM customers")
  const gift = { key: "g:1", customer, amount: 600, reason: { en: "Points" } }
  await expect(say("credit.give", gift)).rejects.toThrow(/app\.json needs/)
  const draft = await say("credit.give", gift, { ...rights, draftId: 3 })
  expect(draft).toMatchObject({ given: false, draft: true })
  expect(h.one("SELECT count(*) FROM store_credit_entries")).toBe(0)

  await Promise.all([say("credit.give", gift, rights), say("credit.give", gift, rights)])
  expect(h.one("SELECT sum(amount) FROM store_credit_entries")).toBe(600)
  const audit = "SELECT after FROM audit_log WHERE action = 'customers:credit.adjust'"
  expect(JSON.parse(h.one(audit))).toMatchObject({ amount: 600, balance: 600, app: "licences" })

  const again = { ...gift, amount: 500 }
  await expect(say("credit.give", again, rights)).rejects.toThrow("another gift")
  const more = { ...again, key: "g:2" }
  await expect(say("credit.give", more, rights)).rejects.toThrow("daily limit")
  // the limit is per app
  await say("credit.give", more, { ...rights, key: "birthday" })
  expect(h.one("SELECT sum(amount) FROM store_credit_entries")).toBe(1100)
})

it("stops an app that has sent its e-mails for the day, but not the others", async () => {
  const { h, order } = await setup()
  const send = (app: string, key: string, at = NOW) =>
    queueAppMessage(
      h.platform,
      { app, key, to: { order }, channelId: 1, text: () => ({ subject: "Hi", body: "There" }) },
      { now: at, dailyMax: 1 },
    )
  await send("licences", "1")
  await expect(send("licences", "2")).rejects.toThrow("limit of e-mails")
  await send("pickup", "1")
  await send("licences", "2", NOW + 86_400_001)
  expect(h.one("SELECT count(*) FROM outbox WHERE payload LIKE '%app_message%'")).toBe(3)
})
