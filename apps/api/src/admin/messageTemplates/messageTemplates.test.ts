import { expect, it } from "vitest"
import { twoChannels } from "../__testing__/twoChannels"

it("keeps templates in the shop they were written in", async () => {
  const t = await twoChannels()
  expect((await t.send("messageTemplates/list", undefined)).status).toBe(401)
  const fields = { name: "News", channel: "email", subject: "Hi", previewText: "", blocks: [] }
  const made = await t.asOwner("messageTemplates/create", fields)
  const { id } = made.body as { id: string }
  expect((await t.asOwner("messageTemplates/list", undefined)).body).toMatchObject({
    items: [{ id }],
  })
  expect((await t.asOwner("messageTemplates/update", { id, name: "" })).status).toBe(400)
  expect((await t.asOwner("messageTemplates/update", { id, name: "May" })).body).toMatchObject({
    name: "May",
    subject: "Hi",
  })
  expect((await t.asOwner("messageTemplates/duplicate", { id })).body).toMatchObject({
    name: "May (copy)",
  })
  expect((await t.asOwner("messageTemplates/delete", { id })).status).toBe(200)
  expect((await t.asOwner("messageTemplates/get", { id })).status).toBe(404)
})
