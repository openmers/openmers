import { expect, it } from "vitest"
import { twoChannels } from "./__testing__/twoChannels"

it("shows whether WhatsApp is connected and refuses what cannot be a server", async () => {
  const t = await twoChannels()
  expect((await t.send("whatsapp/status", undefined)).status).toBe(401)
  expect((await t.asOwner("whatsapp/status", undefined)).body).toMatchObject({ state: "off" })
  expect((await t.asOwner("messageTemplates/list", undefined)).body).toMatchObject({
    whatsapp: false,
  })
  const fetch = () => Promise.reject(new Error("refused"))
  Object.assign(t.h.platform, { outside: { resolve: async () => ["93.184.216.34"], fetch } })
  const connect = (input: object) => t.asOwner("whatsapp/connect", input)
  expect((await connect({ url: "https://wa.example" })).status).toBe(400)
  expect((await connect({ url: "http://wa.example", key: "owa_12345678" })).status).toBe(400)
  const unreachable = await connect({ url: "https://wa.example", key: "owa_12345678" })
  expect(unreachable.status).toBe(409)
  expect((await t.asOwner("whatsapp/code", undefined)).status).toBe(409)
  expect((await t.asOwner("whatsapp/disconnect", undefined)).status).toBe(200)
})

it("answers a report of a server it does not know with 404", async () => {
  const t = await twoChannels()
  const report = { method: "POST", body: "{}", headers: { "x-openwa-signature": "sha256=0" } }
  expect((await t.h.app.request("https://shop.example/hooks/whatsapp/chn_x", report)).status).toBe(
    404,
  )
})
