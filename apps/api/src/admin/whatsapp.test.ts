import { expect, it } from "vitest"
import {
  FAKE_KEYS,
  fakeMeta,
} from "../../../../packages/core/src/features/whatsapp/__testing__/fakeMeta"
import { twoChannels } from "./__testing__/twoChannels"

it("connects a number of Meta's and has a message approved", async () => {
  const t = await twoChannels()
  const meta = fakeMeta()
  Object.assign(t.h.platform, { outside: meta.outside })
  const connect = (input: object) => t.asOwner("whatsapp/connect", input)
  const blocks = [{ type: "text", html: "<p>Hello</p>" }]
  const render = async () =>
    (await t.asOwner("messageTemplates/render", { channel: "whatsapp", blocks })).body
  expect((await t.send("whatsapp/status", undefined)).status).toBe(401)
  expect((await t.asOwner("whatsapp/status", undefined)).body).toMatchObject({ state: "off" })
  expect((await t.asOwner("messageTemplates/list", undefined)).body).toMatchObject({
    whatsapp: false,
  })
  expect((await t.asOwner("whatsapp/submit", { blocks })).status).toBe(409)
  expect((await connect({ ...FAKE_KEYS, token: undefined })).status).toBe(400)
  expect((await connect({ ...FAKE_KEYS, token: "another-token-of-them" })).status).toBe(400)
  meta.state.down = true
  expect((await connect(FAKE_KEYS)).status).toBe(409)
  meta.state.down = false
  const connected = await connect(FAKE_KEYS)
  expect(connected.body).toMatchObject({ state: "on", phone: "+90 555 000 00 00" })
  expect(JSON.stringify(connected.body)).not.toContain(FAKE_KEYS.token)
  expect(await render()).toMatchObject({ chat: { text: "Hello", approval: { state: "none" } } })
  expect((await t.asOwner("whatsapp/submit", { blocks })).body).toMatchObject({ state: "pending" })
  expect(await render()).toMatchObject({ chat: { approval: { state: "pending" } } })
  expect((await t.asOwner("whatsapp/disconnect", undefined)).status).toBe(200)
})

it("answers Meta only for a number it knows", async () => {
  const t = await twoChannels()
  const hook = "https://shop.example/hooks/whatsapp/chn_x"
  const report = { method: "POST", body: "{}", headers: { "x-hub-signature-256": "sha256=0" } }
  expect((await t.h.app.request(hook, report)).status).toBe(404)
  const check = `${hook}?hub.mode=subscribe&hub.verify_token=x&hub.challenge=1`
  expect((await t.h.app.request(check)).status).toBe(404)
})
