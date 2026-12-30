import { expect, it } from "vitest"
import {
  FAKE_BOT_KEY,
  fakeTelegram,
} from "../../../../packages/core/src/features/telegram/__testing__/fakeTelegram"
import { twoChannels } from "./__testing__/twoChannels"

it("connects a bot, hears what is written to it and lets go of it", async () => {
  const t = await twoChannels()
  const { state, outside } = fakeTelegram()
  Object.assign(t.h.platform, { outside })
  const status = async () => (await t.asOwner("telegram/status", undefined)).body
  expect((await t.send("telegram/status", undefined)).status).toBe(401)
  expect(await status()).toMatchObject({ state: "off" })
  expect((await t.asOwner("telegram/connect", { token: "1:x" })).status).toBe(400)
  const connected = await t.asOwner("telegram/connect", { token: FAKE_BOT_KEY })
  expect(connected.body).toMatchObject({ state: "on", username: "atolye_bot" })
  expect(JSON.stringify(connected.body)).not.toContain(FAKE_BOT_KEY)

  const { joinUrl } = (await status()) as { joinUrl: string }
  const start = new URL(joinUrl).searchParams.get("start")
  const chat = { id: 5, type: "private", first_name: "Ada" }
  const hook = (secret: string) =>
    t.h.app.request(String(state.hook?.url), {
      method: "POST",
      headers: { "x-telegram-bot-api-secret-token": secret },
      body: JSON.stringify({ update_id: 1, message: { chat, text: `/start ${start}` } }),
    })
  expect((await hook("forged")).status).toBe(404)
  const heard = await hook(String(state.hook?.secret_token))
  expect(await heard.json()).toMatchObject({ method: "sendMessage", chat_id: "5" })
  expect(await status()).toMatchObject({ chats: [{ name: "Ada", kind: "person" }] })
  const changed = await t.asOwner("telegram/update", { template: "New: {{order_number}}" })
  expect(changed.body).toMatchObject({ template: "New: {{order_number}}" })
  expect((await t.asOwner("telegram/sendTest", {})).status).toBe(200)
  expect(state.sent.at(-1)?.text).toContain("New: 1001")
  const { chats } = (await status()) as { chats: { id: number }[] }
  expect((await t.asOwner("telegram/removeChat", { id: chats[0]?.id })).status).toBe(200)
  expect(await status()).toMatchObject({ chats: [] })
  expect((await t.asOwner("telegram/disconnect", undefined)).status).toBe(200)
  expect(await status()).toMatchObject({ state: "off" })
})
