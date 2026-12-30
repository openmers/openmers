import { afterAll, afterEach, expect, it } from "vitest"
import { openApp } from "../../appKit/openApp"
import { testCodeRunner } from "./__testing__/codeRunner"
import { readySmsApp, smsReady, smsSource } from "./sms"

const codeRunner = testCodeRunner()
const closers: (() => void)[] = []
afterEach(() => {
  for (const close of closers.splice(0)) close()
})
afterAll(() => codeRunner.close())

const manifest = {
  name: "Texts",
  records: ["got"],
  functions: { send: { file: "send.ts" }, ready: { file: "ready.ts" }, got: { file: "got.ts" } },
  sms: { send: "send" },
  services: [{ host: "api.example.com", key: "SMS_KEY", optional: true }],
}
const files = {
  "app.json": JSON.stringify(manifest),
  "ready.ts": `export default (ready, { store }) => store("sms.ready", { ready })`,
  "got.ts": `export default (_, { store }) => store("records.list", { type: "got" })`,
  "send.ts": `export default async (message, { store }) => {
    await store("records.put", { type: "got", key: message.id, data: message })
    if (message.text === "broken") throw new Error("no credit")
    if (message.text === "odd") return "sent"
    return message.to === "+15550000000" ? { refused: "no such number" } : { id: "m-1" }
  }`,
}
const module = {
  sms: { send: async () => ({ providerId: "from the module" }) },
  smsFrom: "SHOP",
}
const message = { idempotencyKey: "evt_1", to: "+905551112233", text: "Hello" }

async function setup() {
  const shop = await openApp({ key: "texts", files }, codeRunner, closers)
  const { platform, channelId, commerce, clock } = shop
  const source = (fallback?: typeof module) =>
    smsSource(commerce, fallback)({ platform, now: clock.now, channelId })
  const saveKey = () =>
    shop.call("serviceKeys.save", { name: "SMS_KEY", hosts: ["api.example.com"], value: "key-1" })
  return { shop, platform, source, saveKey }
}

it("takes over from the module once the app says it is set up and has its key", async () => {
  const t = await setup()
  expect(await t.source()).toBeNull()
  await t.shop.admin("ready", true)
  // without a key it could not send
  expect(await readySmsApp(t.platform)).toBeNull()
  expect(await (await t.source(module))?.send(message)).toEqual({ providerId: "from the module" })

  await t.saveKey()
  expect(await smsReady({ platform: t.platform })).toBe(true)
  const sender = await t.source(module)
  expect(await sender?.send({ ...message, kind: "marketing" })).toEqual({ providerId: "m-1" })
  expect(await sender?.send({ ...message, to: "+15550000000" })).toEqual({
    rejected: "no such number",
  })
  expect(await t.shop.admin("got")).toMatchObject([
    { data: { id: "evt_1", to: "+15550000000", text: "Hello", kind: "info" } },
  ])
  await t.shop.admin("ready", false)
  expect(await t.source()).toBeNull()
})

it("throws what went wrong, and the owners see it at the app", async () => {
  const t = await setup()
  await t.saveKey()
  await t.shop.admin("ready", true)
  const sender = await t.source()
  await expect(sender?.send({ ...message, text: "broken" })).rejects.toThrow("no credit")
  await expect(sender?.send({ ...message, text: "odd" })).rejects.toThrow("neither")
  const { items } = await t.shop.call("storeApps.list")
  expect(items[0].health).toMatchObject({
    state: "failing",
    error: expect.stringContaining("send"),
  })
  await sender?.send(message)
  expect((await t.shop.call("storeApps.list")).items[0].health.state).toBe("ok")
})
