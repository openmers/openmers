import { expect, it } from "vitest"
import { twoChannels } from "../__testing__/twoChannels"

it("creates from a template, edits, and refuses to turn on without an e-mail service", async () => {
  const t = await twoChannels()
  expect((await t.send("automations/list", {})).status).toBe(401)
  const templates = (await t.asOwner("automations/templates", { lang: "tr" })).body as {
    items: { key: string; name: string }[]
  }
  expect(templates.items).toHaveLength(10)
  expect(templates.items[0]).toMatchObject({ key: "cart", name: "Terk edilen sepeti geri kazan" })

  expect((await t.asOwner("automations/create", { template: "nope" })).status).toBe(400)
  const created = (await t.asOwner("automations/create", { template: "thanks" })).body as {
    id: string
    messages: { id: string }[]
  }
  expect(created).toMatchObject({ enabled: false, trigger: "order_placed" })
  const { id, messages } = created
  expect((await t.asOwner("automations/update", { id, name: "Thanks" })).body).toMatchObject({
    name: "Thanks",
  })
  expect((await t.asOwner("automations/update", { id, enabled: true })).status).toBe(409)
  const test = { id, message: messages[0]?.id }
  expect((await t.asOwner("automations/testSend", test)).status).toBe(409)
  const shown = await t.asOwner("messageTemplates/render", {
    blocks: [{ type: "text", html: "<p>Hi {{first_name}}</p>" }],
  })
  expect((shown.body as { html: string }).html).toContain("Hi Ada")
  expect((await t.asOwner("automations/delete", { id })).status).toBe(200)
  expect((await t.asOwner("automations/get", { id })).status).toBe(404)
})
